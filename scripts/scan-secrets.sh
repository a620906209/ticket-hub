#!/usr/bin/env bash
# 掃描目前 commit 可到達的歷史中，每個檔案的每個版本與 commit 訊息是否含有金鑰。
# 用法：bash scripts/scan-secrets.sh [--repo <路徑>] [--allowlist <路徑>]
# 結束碼：0 通過；1 有未豁免的命中；2 掃描沒有完整執行或前置條件不符。
#
# 不用管線與 process substitution 串接指令：上游失敗會被下游的成功蓋掉，不完整的內容會被當成掃描通過。
set -u

readonly IMAGE="trufflesecurity/trufflehog:3.99.1@sha256:5c4d4838b96178c3577c4d2f3f131320991648cffd06ff66f01591f5fd5790cf"
readonly EXIT_PASSED=0
readonly EXIT_FOUND=1
readonly EXIT_INCOMPLETE=2
readonly SCANNER_EXIT_CLEAN=0
readonly SCANNER_EXIT_FOUND=183
# 掃描器依檔案開頭的特徵略過整個檔案；加上換行剛好 4 KB 的純文字前綴後才會被當成文字掃描。
readonly PREFIX_BYTES=4096
# Windows 版 jq 以 CRLF 換行。
readonly CR=$'\r'

# 掃描器的輸出只取固定欄位，每一行輸入對應一行輸出，才能發現解析結果被截斷。
# 路徑必須正好是匯出的檔案，其他值一律不帶出來，避免把掃描器的文字印到公開的 log。
readonly JQ_EXPORTED='def is_exported: type == "string" and test("\\A/scan/(blobs/[0-9a-f]+|text/[0-9a-f]+|commit-messages[.]txt)\\z");'
readonly JQ_FINDINGS="$JQ_EXPORTED"'
def record:
  .SourceMetadata.Data.Filesystem as $fs
  | .DetectorName as $detector
  | .Raw as $raw
  | $fs.line as $line
  | if ($detector | type) == "string" and ($detector | test("\\A[A-Za-z0-9_.-]+\\z"))
      and ($raw | type) == "string" and ($raw | length) > 0
      and ($fs.file | is_exported)
      and ($line == null or (($line | type) == "number" and $line == ($line | floor) and $line >= 1 and $line < 1000000000))
    then ["hit", $detector, ($fs.file | ltrimstr("/scan/")), (if $line == null then "-" else ($line | floor | tostring) end), ($raw | @base64)] | join("\t")
    else "bad" end;
try (fromjson | record) catch "bad"'
readonly JQ_LOG="$JQ_EXPORTED"'
def record:
  if (.level | type) == "string" and (.level | startswith("info")) then
    if .msg != "finished scanning" then "info"
    elif (.chunks | type) == "number" and .chunks > 0 then "done"
    else "empty" end
  else "error\t" + (.path | if is_exported then ltrimstr("/scan/") else "-" end) end;
try (fromjson | record) catch "error\t-"'

# 豁免比對在掃描端做：清單裡只有雜湊，掃描器無法依雜湊略過。
readonly JQ_MATCH='($allowed | split("\n")) as $keys
| split("\t") as $finding
| (if any($keys[]; . == $finding[0] + ":" + $finding[1]) then "exempt" else "open" end) + "\t" + .'

fail() {
  echo "掃描失敗：$1"
  exit "$EXIT_INCOMPLETE"
}

parse_arguments() {
  script_root="${BASH_SOURCE[0]%/*}/.."
  repo="$script_root"
  allowlist="$script_root/.security/secret-scan-allowlist.txt"
  while [ $# -gt 0 ]; do
    [ $# -ge 2 ] || fail "參數缺少值：$1"
    case "$1" in
      --repo) repo="$2" ;;
      --allowlist) allowlist="$2" ;;
      *) fail "不認得的參數：$1" ;;
    esac
    shift 2
  done
}

check_prerequisites() {
  local tool shallow
  for tool in git jq docker sha256sum base64; do
    command -v "$tool" > /dev/null || fail "缺少必要工具：$tool"
  done
  shallow="$(git -C "$repo" rev-parse --is-shallow-repository)" || fail "取得歷史失敗：受測路徑不是 git repo"
  [ "$shallow" = false ] || fail "受測 repo 是淺層 clone，掃描需要完整歷史"
}

# 清單錯誤要在掃描前擋下：默默略過寫錯的行，會讓人以為它仍然有效。
load_allowlist() {
  local line number=0 key reason_text
  local entry='^([A-Za-z0-9_.-]+):([0-9a-f]{64})[[:space:]]+#(.*)$'
  [ -f "$allowlist" ] && [ -r "$allowlist" ] || fail "找不到或無法讀取豁免清單：$allowlist"
  allowed_keys=""
  while IFS= read -r line || [ -n "$line" ]; do
    number=$((number + 1))
    line="${line%"$CR"}"
    [[ ! $line =~ ^[[:space:]]*(#.*)?$ ]] || continue
    [[ $line =~ $entry ]] || fail "豁免清單格式錯誤：$allowlist 第 $number 行"
    key="${BASH_REMATCH[1]}:${BASH_REMATCH[2]}"
    reason_text="${BASH_REMATCH[3]}"
    [[ $reason_text =~ [^[:space:]] ]] || fail "豁免清單缺少理由：$allowlist 第 $number 行"
    allowed_keys+="$key"$'\n'
  done < "$allowlist"
}

create_work_directory() {
  work_dir="$(mktemp -d)" || fail "無法建立暫存目錄"
  trap 'rm -rf "$work_dir"' EXIT
  trap 'exit "$EXIT_INCOMPLETE"' INT TERM
  # 掛載給掃描器的目錄只放要掃描的內容，清單等其他暫存檔放在外層。
  scan_dir="$work_dir/scan"
  blobs_dir="$scan_dir/blobs"
  text_dir="$scan_dir/text"
  messages_file="$scan_dir/commit-messages.txt"
  mkdir "$scan_dir" "$blobs_dir" || fail "無法建立暫存目錄"
}

# 不讀使用者與系統的 git 設定，避免 autocrlf、屬性檔或 log 格式設定改變匯出的內容。
scan_git() {
  GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$work_dir/gitconfig" GIT_ATTR_NOSYSTEM=1 \
    git --git-dir="$work_dir/repo.git" "$@"
}

fetch_history() {
  local step="取得歷史失敗" top
  top="$(git -C "$repo" rev-parse --show-toplevel)" || fail "$step"
  : > "$work_dir/gitconfig" || fail "$step"
  git config --file "$work_dir/gitconfig" safe.directory "$top" || fail "$step"
  scan_git init -q --bare --template= "$work_dir/repo.git" || fail "$step"
  scan_git config core.autocrlf false || fail "$step"
  scan_git config core.attributesFile /dev/null || fail "$step"
  # 只抓 HEAD，範圍固定為目前 commit 可到達的歷史，detached HEAD 與 worktree 也適用。
  scan_git fetch -q --no-tags "$top" HEAD:refs/heads/scan 2> "$work_dir/git.err" || fail "$step"
}

list_blobs() {
  local step="列出檔案版本失敗" sha type size
  scan_git rev-list --objects --no-object-names scan > "$work_dir/objects" || fail "$step"
  scan_git cat-file --batch-check < "$work_dir/objects" > "$work_dir/object-types" || fail "$step"
  declare -gA blob_sizes=()
  blob_bytes=0
  nonempty_count=0
  : > "$work_dir/tree-input" || fail "$step"
  : > "$work_dir/nonempty" || fail "$step"
  while read -r sha type size; do
    [ "$type" != missing ] || fail "$step：歷史中有缺少的物件"
    [ "$type" = blob ] || continue
    blob_sizes[$sha]="$size"
    blob_bytes=$((blob_bytes + size))
    printf '100644 blob %s\t%s\n' "$sha" "$sha" >> "$work_dir/tree-input" || fail "$step"
    [ "$size" -gt 0 ] || continue
    nonempty_count=$((nonempty_count + 1))
    echo "$sha" >> "$work_dir/nonempty" || fail "$step"
  done < "$work_dir/object-types"
  [ "${#blob_sizes[@]}" -gt 0 ] || fail "$step：歷史中沒有任何檔案版本"
}

# 以 blob SHA 為檔名一次匯出：逐一呼叫 cat-file 在 Windows 太慢，SHA 檔名也不受 .gitattributes 影響。
export_blobs() {
  local step="匯出檔案失敗" tree
  scan_git mktree < "$work_dir/tree-input" > "$work_dir/tree" || fail "$step"
  read -r tree < "$work_dir/tree" || fail "$step"
  GIT_INDEX_FILE="$work_dir/index" scan_git read-tree "$tree" || fail "$step"
  GIT_INDEX_FILE="$work_dir/index" scan_git --work-tree="$blobs_dir" checkout-index -a --prefix="$blobs_dir/" || fail "$step"
  verify_exported "$blobs_dir" "$blob_bytes" "$step"
}

# 掃描器依檔案開頭的特徵略過整個檔案（例如 PDF），開頭放一行純文字就不會略過。
build_text_prefix() {
  printf -v text_prefix '%*s' "$((PREFIX_BYTES - 1))" ''
  text_prefix="${text_prefix// /x}"
}

export_text_copies() {
  local step="匯出檔案失敗"
  cp -R "$blobs_dir" "$text_dir" || fail "$step"
  # 空檔案沒有第 1 行，sed 不會插入任何內容。
  (cd "$text_dir" && LC_ALL=C xargs -r sed -b -i "1s/^/$text_prefix\n/" < "$work_dir/nonempty") || fail "$step"
  verify_exported "$text_dir" "$((blob_bytes + nonempty_count * PREFIX_BYTES))" "$step"
}

# 檔案數與總大小任一不符，代表有內容沒有匯出完整。
verify_exported() {
  local directory="$1" expected_bytes="$2" step="$3" size count=0 bytes=0
  find "$directory" -type f -printf '%s\n' > "$work_dir/sizes" || fail "$step"
  while read -r size; do
    count=$((count + 1))
    bytes=$((bytes + size))
  done < "$work_dir/sizes"
  [ "$count" -eq "${#blob_sizes[@]}" ] && [ "$bytes" -eq "$expected_bytes" ] ||
    fail "$step：掃描內容不完整（${directory##*/}/ 的檔案數或大小不符）"
}

export_commit_messages() {
  local step="匯出 commit 訊息失敗"
  # 訊息內文一律縮排一格，行首的 ==== 只會是分隔行。分隔行不放 SHA，掃描器可能把它當成金鑰。
  printf '%s\n' "$text_prefix" > "$messages_file" || fail "$step"
  scan_git log --format='====%n%w(0,1,1)%B' scan >> "$messages_file" || fail "$step"
  scan_git log --format=%H scan > "$work_dir/commits" || fail "$step"
  grep -a -n '^====$' "$messages_file" > "$work_dir/separators" || fail "$step"
  mapfile -t commit_shas < "$work_dir/commits"
  mapfile -t separator_lines < "$work_dir/separators"
  [ "${#commit_shas[@]}" -eq "${#separator_lines[@]}" ] || fail "$step：commit 清單與分隔行數量不同"
}

ensure_image() {
  docker image inspect "$IMAGE" > "$work_dir/image.log" 2>&1 ||
    docker pull "$IMAGE" > "$work_dir/image.log" 2>&1 ||
    fail "取得掃描器映像失敗"
}

run_scanner() {
  local source="$scan_dir"
  # 來源不存在時 Docker Desktop 不會報錯，只會掛進空目錄。
  [ -d "$source" ] || fail "掃描內容不完整：找不到要掛載的目錄"
  if command -v cygpath > /dev/null; then
    source="$(cygpath -m "$scan_dir")" || fail "無法轉換掛載路徑"
  fi
  # 不驗證金鑰且停用網路：命中值不得送到任何外部服務。
  MSYS_NO_PATHCONV=1 docker run --rm --network none \
    --mount "type=bind,source=$source,target=/scan,readonly" \
    "$IMAGE" filesystem /scan --no-update --no-verification --no-ignore-tag \
    --json --fail --fail-on-scan-errors > "$work_dir/stdout" 2> "$work_dir/stderr"
  scanner_status=$?
}

# 判定依固定順序，回報第一個不符合的原因。
set_reason() {
  [ -n "$reason" ] || reason="$1"
}

# 輸出每一行的解析結果到 records 陣列；行數不符代表解析被截斷。
parse_lines() {
  local program="$1" input="$2" lines
  jq -R -r "$program" < "$input" > "$input.records" || fail "無法解析掃描器的輸出（掃描器結束碼 $scanner_status）"
  mapfile -t lines < "$input"
  mapfile -t records < "$input.records"
  # 陣列賦值內寫 $'\r' 在 Git Bash 不會生效，須用變數。
  records=("${records[@]%"$CR"}")
  [ "${#records[@]}" -eq "${#lines[@]}" ]
}

hash_value() {
  local step="無法計算命中值的雜湊（掃描器結束碼 $scanner_status）"
  printf '%s' "$1" > "$work_dir/value.base64" || fail "$step"
  base64 -d < "$work_dir/value.base64" > "$work_dir/value" || fail "$step"
  sha256sum < "$work_dir/value" > "$work_dir/value.sha256" || fail "$step"
  read -r value_hash _ < "$work_dir/value.sha256" || fail "$step"
  [[ $value_hash =~ ^[0-9a-f]{64}$ ]] || fail "$step"
}

# 匯出檔案的路徑轉成 blob SHA 或 messages；不在本次匯出清單內時回傳非 0。
resolve_target() {
  if [ "$1" = commit-messages.txt ]; then
    target=messages
    return 0
  fi
  target="${1#*/}"
  [ -n "${blob_sizes[$target]-}" ]
}

# 兩份副本的相同命中只算一筆；text/ 的副本多了第一行，行號要減回去。
collect_findings() {
  local record kind detector file line encoded key
  local -A seen=() hashes=()
  findings=()
  parse_lines "$JQ_FINDINGS" "$work_dir/stdout" || set_reason "掃描器的輸出無法判讀"
  for record in "${records[@]}"; do
    IFS=$'\t' read -r kind detector file line encoded <<< "$record"
    if [ "$kind" != hit ] || ! resolve_target "$file"; then
      set_reason "掃描器的輸出無法判讀"
      continue
    fi
    if [ "${file%%/*}" = text ] && [ "$line" != - ]; then
      line=$((line - 1))
    fi
    if [ -z "${hashes[$encoded]-}" ]; then
      hash_value "$encoded"
      hashes[$encoded]="$value_hash"
    fi
    key="$detector"$'\t'"${hashes[$encoded]}"$'\t'"$target"$'\t'"$line"
    [ -z "${seen[$key]-}" ] || continue
    seen[$key]=1
    findings+=("$key")
  done
  if [ "$scanner_status" -eq "$SCANNER_EXIT_FOUND" ] && [ "${#records[@]}" -eq 0 ]; then
    set_reason "掃描器的輸出無法判讀"
  elif [ "$scanner_status" -eq "$SCANNER_EXIT_CLEAN" ] && [ "${#records[@]}" -gt 0 ]; then
    set_reason "掃描器的輸出無法判讀"
  fi
}

check_scanner_log() {
  local record finished="" empty="" complete_lines=0
  local -A seen=()
  unscanned=()
  parse_lines "$JQ_LOG" "$work_dir/stderr" || complete_lines=1
  for record in "${records[@]}"; do
    case "$record" in
      done) finished=1 ;;
      empty) empty=1 ;;
      error$'\t'*)
        record="${record#*$'\t'}"
        [ -z "${seen[$record]-}" ] || continue
        seen[$record]=1
        unscanned+=("$record")
        ;;
    esac
  done
  [ -n "$finished" ] && [ -z "$empty" ] || set_reason "掃描內容不完整：掃描器沒有回報完成或掃描量為 0"
  [ "${#unscanned[@]}" -eq 0 ] || set_reason "有檔案沒有掃完"
  [ "$complete_lines" -eq 0 ] || set_reason "掃描器的輸出無法判讀"
}

# 兩類筆數相加必須等於全部命中，否則代表比對結果被截斷。
match_allowlist() {
  local step="無法比對豁免清單（掃描器結束碼 $scanner_status）" record
  exempt_count=0
  open_findings=()
  [ "${#findings[@]}" -gt 0 ] || return 0
  printf '%s' "$allowed_keys" > "$work_dir/allowed" || fail "$step"
  printf '%s\n' "${findings[@]}" > "$work_dir/findings" || fail "$step"
  jq -R -r --rawfile allowed "$work_dir/allowed" "$JQ_MATCH" < "$work_dir/findings" > "$work_dir/matched" || fail "$step"
  while IFS= read -r record; do
    record="${record%"$CR"}"
    case "$record" in
      exempt$'\t'*) exempt_count=$((exempt_count + 1)) ;;
      open$'\t'*) open_findings+=("${record#*$'\t'}") ;;
    esac
  done < "$work_dir/matched"
  [ "$((exempt_count + ${#open_findings[@]}))" -eq "${#findings[@]}" ] || set_reason "掃描器的輸出無法判讀"
}

# 檔名可能含換行或 workflow command，以 JSON 字串輸出；JSON 編碼不會改變 ##[，需另外改寫。
encode_path() {
  local step="無法輸出檔案路徑"
  printf '%s' "$1" > "$work_dir/path" || fail "$step"
  jq -R -s -c . < "$work_dir/path" > "$work_dir/path.json" || fail "$step"
  read -r encoded_path < "$work_dir/path.json" || fail "$step"
  encoded_path="${encoded_path%"$CR"}"
  encoded_path="${encoded_path//"##["/'##\u005b'}"
}

# 找出最早讓該檔案版本出現的 commit 與路徑。--diff-merges=separate 讓合併 commit 自己的變更也列入。
# 回傳 0 找到、1 查不到、2 查詢指令失敗。
locate_blob() {
  local blob="$1" token commit="" new_blob path
  location=""
  scan_git log --topo-order --reverse --diff-merges=separate --no-renames --raw --no-abbrev -z \
    --format='commit %H' --find-object="$blob" scan > "$work_dir/location" || return 2
  while IFS= read -r -d '' token; do
    token="${token#$'\n'}"
    case "$token" in
      "commit "*) commit="${token#commit }" ;;
      :*)
        read -r _ _ _ new_blob _ <<< "$token"
        IFS= read -r -d '' path || break
        if [ "$new_blob" = "$blob" ]; then
          encode_path "$path"
          location="檔案 $encoded_path  commit $commit"
          return 0
        fi
        ;;
    esac
  done < "$work_dir/location"
  return 1
}

# 同一個檔案版本只查一次歷史；結果放在 blob_location。
locate_blob_once() {
  local blob="$1" result=0
  if [ -z "${locations[$blob]-}" ]; then
    locate_blob "$blob" || result=$?
    [ "$result" -ne 2 ] || set_reason "查詢 commit 失敗"
    locations[$blob]="${location:-blob $blob}"
  fi
  blob_location="${locations[$blob]}"
}

# 訊息檔的命中屬於該行之前最近的分隔行，分隔行的順序與 commit 清單相同。
locate_message() {
  local line="$1" index
  message_location="commit 訊息  commit 不明"
  [ "$line" != - ] || return 0
  for index in "${!separator_lines[@]}"; do
    [ "${separator_lines[$index]%%:*}" -le "$line" ] || break
    message_location="commit 訊息  commit ${commit_shas[$index]}"
  done
}

# 在印出判定之前先查完位置：查詢失敗會改變判定。
# 只輸出偵測器、位置與雜湊；Actions log 任何人都能看。
describe_findings() {
  local finding detector hash target line
  local -A locations=()
  descriptions=()
  for finding in "${open_findings[@]}"; do
    IFS=$'\t' read -r detector hash target line <<< "$finding"
    if [ "$target" = messages ]; then
      locate_message "$line"
      descriptions+=("- 未豁免：$detector  $message_location  SHA-256 $hash")
      continue
    fi
    locate_blob_once "$target"
    if [ "$line" = - ]; then
      line="行號不明"
    else
      line="行 $line"
    fi
    descriptions+=("- 未豁免：$detector  $blob_location  $line  SHA-256 $hash")
  done
}

print_findings() {
  echo "未豁免的命中：${#open_findings[@]} 筆"
  [ "${#descriptions[@]}" -eq 0 ] || printf '%s\n' "${descriptions[@]}"
}

print_unscanned() {
  local file
  for file in "${unscanned[@]}"; do
    if ! resolve_target "$file"; then
      echo "- 沒有掃完：無法對應到檔案"
    elif [ "$target" = messages ]; then
      echo "- 沒有掃完：commit 訊息"
    elif locate_blob "$target"; then
      echo "- 沒有掃完：$location  blob $target"
    else
      echo "- 沒有掃完：blob $target"
    fi
  done
}

report() {
  describe_findings
  echo "已豁免 $exempt_count 筆"
  if [ -n "$reason" ]; then
    echo "掃描失敗：$reason（掃描器結束碼 $scanner_status）"
    print_unscanned
    print_findings
    exit "$EXIT_INCOMPLETE"
  fi
  if [ "${#open_findings[@]}" -gt 0 ]; then
    echo "掃描失敗：有未豁免的命中"
    print_findings
    exit "$EXIT_FOUND"
  fi
  echo "掃描通過：沒有未豁免的命中"
  exit "$EXIT_PASSED"
}

main() {
  parse_arguments "$@"
  check_prerequisites
  load_allowlist
  create_work_directory
  fetch_history
  list_blobs
  export_blobs
  build_text_prefix
  export_text_copies
  export_commit_messages
  ensure_image
  run_scanner
  reason=""
  if [ "$scanner_status" -ne "$SCANNER_EXIT_CLEAN" ] && [ "$scanner_status" -ne "$SCANNER_EXIT_FOUND" ]; then
    set_reason "掃描沒有完成"
  fi
  collect_findings
  check_scanner_log
  match_allowlist
  report
}

main "$@"
