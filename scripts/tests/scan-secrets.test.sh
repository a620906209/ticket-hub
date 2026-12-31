#!/usr/bin/env bash
# 掃描腳本若在沒有完整執行時回報通過，外洩的金鑰會被 CI 放行，所以每條失敗路徑都驗退出碼與輸出。
# docker 以假指令取代，不需要 Docker。失敗訊息只印案例名稱與預期字串，不印腳本輸出，避免假金鑰進入證據紀錄。
set -u

root="$(cd "$(dirname "$0")/../.." && pwd)"
script="$root/scripts/scan-secrets.sh"
failures=0

report_failure() {
  echo "FAIL: $1"
  failures=$((failures + 1))
}

assert_equal() {
  [ "$2" = "$3" ] || report_failure "$1: expected [$3], got [$2]"
}

assert_contains() {
  case "$2" in
    *"$3"*) ;;
    *) report_failure "$1: output lacks [$3]" ;;
  esac
}

assert_excludes() {
  case "$2" in
    *"$3"*) report_failure "$1: output must not contain [$3]" ;;
  esac
}

assert_no_secret() {
  case "$2" in
    *"$3"*) report_failure "$1: output leaks a fake secret" ;;
  esac
}

work="$(mktemp -d)" || exit 1
trap 'rm -rf "$work"' EXIT

real_git="$(command -v git)"
real_sed="$(command -v sed)"
real_cp="$(command -v cp)"

write_command() {
  printf '#!%s\n%s\n' "$BASH" "$2" > "$1"
  chmod +x "$1"
}

# 假的 docker 一律排在真的前面。缺工具案例只用這個目錄，才能逐一移除指令。
toolbox="$work/toolbox"
mkdir "$toolbox"
for tool in git jq sha256sum base64; do
  write_command "$toolbox/$tool" "exec \"$(command -v "$tool")\" \"\$@\""
done
write_command "$toolbox/docker" 'echo "$*" >> "$FAKE_DIR/docker.log"
case "$1" in
  image) exit "$(cat "$FAKE_DIR/image_status")" ;;
  pull) exit "$(cat "$FAKE_DIR/pull_status")" ;;
esac
printf "%s\n" "$@" > "$FAKE_DIR/run.args"
for argument in "$@"; do
  case "$argument" in
    type=bind,*) source="${argument#*source=}"; find "${source%%,*}" -mindepth 1 -maxdepth 1 -printf "%f\n" | LC_ALL=C sort > "$FAKE_DIR/mounted" ;;
  esac
done
cat "$FAKE_DIR/stdout"
cat "$FAKE_DIR/stderr" >&2
exit "$(cat "$FAKE_DIR/status")"'

# 一般案例只需要假的 docker 蓋過真的，其餘用系統指令。
toolbox_docker="$work/fake-docker"
mkdir "$toolbox_docker"
cp "$toolbox/docker" "$toolbox_docker/docker"

commit_file() {
  printf '%s\n' "$3" > "$1/$2"
  git -C "$1" add -- "$2"
  git -C "$1" commit -qm "${4:-add $2}"
}

create_repo() {
  git init -q "$1"
  git -C "$1" config user.email test@example.com
  git -C "$1" config user.name test
  git -C "$1" config core.autocrlf false
}

repo="$work/repo"
create_repo "$repo"
commit_file "$repo" app.conf "first setting"
first_commit="$(git -C "$repo" rev-parse HEAD)"
first_blob="$(git -C "$repo" rev-parse HEAD:app.conf)"
commit_file "$repo" notes.txt "second setting"
second_commit="$(git -C "$repo" rev-parse HEAD)"
second_blob="$(git -C "$repo" rev-parse HEAD:notes.txt)"

finished_line() {
  printf '{"level":"info-0","msg":"finished scanning","chunks":%s}\n' "${1:-4}"
}

# 每個案例從「掃描完整執行、沒有命中」開始，只改要驗的部分。
new_case() {
  case_dir="$(mktemp -d "$work/case.XXXXXX")"
  mkdir "$case_dir/tmp" "$case_dir/shims"
  : > "$case_dir/docker.log"
  : > "$case_dir/stdout"
  : > "$case_dir/allowlist"
  finished_line > "$case_dir/stderr"
  echo 0 > "$case_dir/status"
  echo 0 > "$case_dir/image_status"
  echo 0 > "$case_dir/pull_status"
}

run_scan() {
  local target="${1:-$repo}" path="${scan_path:-$case_dir/shims:$toolbox_docker:$PATH}"
  output="$(FAKE_DIR="$case_dir" TMPDIR="$case_dir/tmp" PATH="$path" "$BASH" "$script" --repo "$target" --allowlist "$case_dir/allowlist" 2>&1)"
  status=$?
  assert_equal "$case_name: temp directory removed" "$(ls -A "$case_dir/tmp")" ""
}

assert_failed() {
  assert_equal "$case_name status" "$status" 2
  assert_excludes "$case_name" "$output" "掃描通過"
  local expected
  for expected in "$@"; do
    assert_contains "$case_name" "$output" "$expected"
  done
}

assert_not_scanned() {
  [ ! -e "$case_dir/run.args" ] || report_failure "$case_name: scanner was run"
}

# ---- 前置檢查與準備內容 ----

# 失敗案例的對照組：沒有注入任何失敗時必須成功，否則失敗案例可能是因為其他原因而通過。
case_name="nothing fails"
new_case
run_scan
assert_equal "$case_name status" "$status" 0

case_name="shallow clone"
new_case
git clone -q --depth 1 "file://$repo" "$case_dir/shallow"
run_scan "$case_dir/shallow"
assert_failed "完整歷史"
assert_not_scanned

for tool in git jq docker sha256sum base64; do
  case_name="missing $tool"
  new_case
  cp "$toolbox"/* "$case_dir/shims/"
  rm "$case_dir/shims/$tool"
  scan_path="$case_dir/shims" run_scan
  assert_failed "缺少必要工具：$tool"
  assert_not_scanned
done

case_name="docker pull fails"
new_case
echo 1 > "$case_dir/image_status"
echo 1 > "$case_dir/pull_status"
run_scan
assert_failed "取得掃描器映像"
assert_not_scanned

case_name="repository without commits"
new_case
create_repo "$case_dir/empty"
run_scan "$case_dir/empty"
assert_failed "取得歷史"
assert_not_scanned

case_name="history without any file"
new_case
create_repo "$case_dir/no-files"
git -C "$case_dir/no-files" commit -q --allow-empty -m "no files"
run_scan "$case_dir/no-files"
assert_failed "列出檔案版本"
assert_not_scanned

case_name="cat-file reports missing object"
new_case
write_command "$case_dir/shims/git" "\"$real_git\" \"\$@\" || exit
for argument in \"\$@\"; do
  [ \"\$argument\" = cat-file ] && echo '0000000000000000000000000000000000000000 missing'
done
exit 0"
run_scan
assert_failed "列出檔案版本"
assert_not_scanned

# 先輸出部分內容再失敗：只看輸出不看結束碼的實作會把不完整的清單當成完整。
for entry in "fetch 取得歷史" "rev-list 列出檔案版本" "cat-file 列出檔案版本" "mktree 匯出檔案" \
  "read-tree 匯出檔案" "checkout-index 匯出檔案" "log 匯出 commit 訊息"; do
  subcommand="${entry%% *}"
  case_name="git $subcommand fails"
  new_case
  write_command "$case_dir/shims/git" "for argument in \"\$@\"; do
  if [ \"\$argument\" = $subcommand ]; then
    \"$real_git\" \"\$@\" > \"\$FAKE_DIR/partial\"
    read -r line < \"\$FAKE_DIR/partial\" && printf '%s\n' \"\$line\"
    exit 1
  fi
done
exec \"$real_git\" \"\$@\""
  run_scan
  assert_failed "${entry#* }"
  assert_not_scanned
done

case_name="commit list and separators differ"
new_case
write_command "$case_dir/shims/git" "for argument in \"\$@\"; do
  if [ \"\$argument\" = --format=%H ]; then
    \"$real_git\" \"\$@\" > \"\$FAKE_DIR/partial\" || exit
    read -r line < \"\$FAKE_DIR/partial\" && printf '%s\n' \"\$line\"
    exit 0
  fi
done
exec \"$real_git\" \"\$@\""
run_scan
assert_failed "匯出 commit 訊息"
assert_not_scanned

case_name="sed fails"
new_case
write_command "$case_dir/shims/sed" "\"$real_sed\" \"\$@\"; exit 1"
run_scan
assert_failed "匯出檔案"
assert_not_scanned

case_name="cp fails"
new_case
write_command "$case_dir/shims/cp" "\"$real_cp\" \"\$@\"; exit 1"
run_scan
assert_failed "匯出檔案"
assert_not_scanned

case_name="sed truncates output and exits 0"
new_case
write_command "$case_dir/shims/sed" "\"$real_sed\" \"\$@\" || exit
: > \"\${@: -1}\""
run_scan
assert_failed "匯出檔案"
assert_not_scanned

# ---- 執行掃描與完整性判定 ----

# 假金鑰只含數字，執行時產生，不寫入 repo，也不出現在任何失敗訊息。
secret="$RANDOM$RANDOM$RANDOM"
raw="Server=db.example.internal;Password=$secret"

hit_json() {
  local file="$1" line="${2:-1}" detector="${3:-SQLServer}" value="${4:-$raw}"
  printf '{"SourceMetadata":{"Data":{"Filesystem":{"file":"%s","line":%s}}},"DetectorName":"%s","Raw":"%s","RawV2":"%s","Redacted":"%s","SecretParts":{"password":"%s"}}\n' \
    "$file" "$line" "$detector" "$value" "$value" "$value" "$value"
}

error_line() {
  printf '{"level":"error","msg":"error scanning file","path":"%s","error":"unable to handle file"}\n' "$1"
}

# 掃描器回報完成且 183，含一筆命中。
with_hit() {
  hit_json "/scan/blobs/$first_blob" >> "$case_dir/stdout"
  echo 183 > "$case_dir/status"
}

case_name="clean scan passes"
new_case
run_scan
assert_equal "$case_name status" "$status" 0
assert_contains "$case_name" "$output" "掃描通過"
run_args="$(cat "$case_dir/run.args" 2>/dev/null)"
for argument in --rm --network none filesystem /scan --no-update --no-verification --no-ignore-tag --json --fail --fail-on-scan-errors; do
  grep -qxF -- "$argument" "$case_dir/run.args" 2>/dev/null || report_failure "$case_name: docker run lacks argument [$argument]"
done
case "$run_args" in
  *"--network"$'\n'"none"*) ;;
  *) report_failure "$case_name: network is not disabled" ;;
esac
grep -qE '^[a-z0-9./-]+:[A-Za-z0-9._-]+@sha256:[0-9a-f]{64}$' "$case_dir/run.args" 2>/dev/null ||
  report_failure "$case_name: image is not pinned by digest"
assert_equal "$case_name mount count" "$(grep -cE -- '^(--mount|--volume|-v)(=|$)' "$case_dir/run.args" 2>/dev/null)" 1
grep -qE '^type=bind,source=[^,]+,target=/scan,readonly$' "$case_dir/run.args" 2>/dev/null ||
  report_failure "$case_name: mount is not a read-only bind on /scan"
assert_equal "$case_name mounted content" "$(cat "$case_dir/mounted" 2>/dev/null)" $'blobs\ncommit-messages.txt\ntext'

for code in 1 125; do
  case_name="scanner exits $code"
  new_case
  echo "$code" > "$case_dir/status"
  run_scan
  assert_failed "掃描沒有完成" "掃描器結束碼 $code"
done

case_name="stdout is not JSON"
new_case
with_hit
echo "plain text" >> "$case_dir/stdout"
run_scan
assert_failed "輸出無法判讀"

for field in DetectorName Raw file; do
  case_name="hit without $field"
  new_case
  with_hit
  sed -i "s/\"$field\":/\"x$field\":/" "$case_dir/stdout"
  run_scan
  assert_failed "輸出無法判讀"
done

for file in /scan/other.txt "/scan/blobs/0000000000000000000000000000000000000000" "/elsewhere/blobs/$first_blob"; do
  case_name="hit in unexported file $file"
  new_case
  hit_json "$file" > "$case_dir/stdout"
  echo 183 > "$case_dir/status"
  run_scan
  assert_failed "輸出無法判讀"
done

case_name="183 without hits"
new_case
echo 183 > "$case_dir/status"
run_scan
assert_failed "輸出無法判讀"

case_name="0 with hits"
new_case
with_hit
echo 0 > "$case_dir/status"
run_scan
assert_failed "輸出無法判讀"

case_name="no finished message"
new_case
: > "$case_dir/stderr"
run_scan
assert_failed "內容不完整"

case_name="zero chunks"
new_case
finished_line 0 > "$case_dir/stderr"
run_scan
assert_failed "內容不完整"

case_name="one file is not exported"
new_case
write_command "$case_dir/shims/git" "\"$real_git\" \"\$@\" || exit
for argument in \"\$@\"; do
  case \"\$argument\" in
    --prefix=*) set -- \"\${argument#--prefix=}\"*; rm \"\$1\"; break ;;
  esac
done
exit 0"
run_scan
assert_failed "內容不完整"
assert_not_scanned

case_name="one exported file is truncated"
new_case
write_command "$case_dir/shims/git" "\"$real_git\" \"\$@\" || exit
for argument in \"\$@\"; do
  case \"\$argument\" in
    --prefix=*) set -- \"\${argument#--prefix=}\"*; : > \"\$1\"; break ;;
  esac
done
exit 0"
run_scan
assert_failed "內容不完整（blobs/"
assert_not_scanned

for code in 0 183; do
  for copy in blobs text; do
    case_name="file error with status $code in $copy"
    new_case
    [ "$code" -eq 0 ] || with_hit
    error_line "/scan/$copy/$second_blob" >> "$case_dir/stderr"
    run_scan
    assert_failed "有檔案沒有掃完" '"notes.txt"' "$second_commit" "$second_blob"
    assert_excludes "$case_name" "$output" "unable to handle file"
  done

  case_name="non JSON stderr with status $code"
  new_case
  [ "$code" -eq 0 ] || with_hit
  echo "panic: something" >> "$case_dir/stderr"
  run_scan
  assert_failed "有檔案沒有掃完"
  assert_excludes "$case_name" "$output" "panic: something"
done

case_name="error path is not an exported file"
new_case
error_line "/scan/blobs/zzz-marker" >> "$case_dir/stderr"
run_scan
assert_failed "有檔案沒有掃完"
assert_excludes "$case_name" "$output" "zzz-marker"

# NTFS 不允許這些檔名，直接以 git 物件建立。
weird_repo="$work/weird"
create_repo "$weird_repo"
weird_blob="$(echo weird | git -C "$weird_repo" hash-object -w --stdin)"
printf '100644 blob %s\t%s\0' "$weird_blob" $'a\n::error::b##[error]c' > "$work/weird-tree"
weird_tree="$(git -C "$weird_repo" mktree -z < "$work/weird-tree")"
weird_commit="$(git -C "$weird_repo" commit-tree -m weird "$weird_tree")"
git -C "$weird_repo" update-ref HEAD "$weird_commit"

case_name="file error on unusual file name"
new_case
error_line "/scan/blobs/$weird_blob" >> "$case_dir/stderr"
run_scan "$weird_repo"
assert_failed "有檔案沒有掃完" '"a\n::error::b##\u005berror]c"' "$weird_commit"
assert_excludes "$case_name" "$output" "##["
case $'\n'"$output" in
  *$'\n::'*) report_failure "$case_name: a line starts with ::" ;;
esac

case_name="same hit in both copies counts once"
new_case
hit_json "/scan/blobs/$first_blob" 1 > "$case_dir/stdout"
hit_json "/scan/text/$first_blob" 2 >> "$case_dir/stdout"
echo 183 > "$case_dir/status"
run_scan
assert_equal "$case_name status" "$status" 1
assert_contains "$case_name" "$output" "未豁免的命中：1 筆"
assert_no_secret "$case_name" "$output" "$secret"

# 掃描後用到的指令中途失敗時，不得把只處理到一半的結果當成掃描通過。
for tool in jq sha256sum base64; do
  case_name="$tool fails after scan"
  new_case
  with_hit
  hit_json "/scan/blobs/$second_blob" 1 SQLServer "$raw-2" >> "$case_dir/stdout"
  write_command "$case_dir/shims/$tool" "\"$(command -v "$tool")\" \"\$@\"
status=\$?
echo >> \"\$FAKE_DIR/calls\"
[ \"\$(grep -c '' \"\$FAKE_DIR/calls\")\" -lt 2 ] || exit 1
exit \"\$status\""
  run_scan
  assert_failed
  assert_no_secret "$case_name" "$output" "$secret"
done

# ---- 豁免清單 ----

sha256_of() {
  local digest
  digest="$(printf '%s' "$1" | sha256sum)"
  printf '%s' "${digest%% *}"
}

allow() {
  printf '%s:%s  # 測試用假值\n' "${2:-SQLServer}" "$(sha256_of "$1")" >> "$case_dir/allowlist"
}

case_name="all hits are allowed"
new_case
with_hit
hit_json "/scan/blobs/$second_blob" >> "$case_dir/stdout"
allow "$raw"
run_scan
assert_equal "$case_name status" "$status" 0
assert_contains "$case_name" "$output" "掃描通過"
assert_contains "$case_name" "$output" "已豁免 2 筆"
assert_no_secret "$case_name" "$output" "$secret"

case_name="allowed hits with file error"
new_case
with_hit
allow "$raw"
error_line "/scan/blobs/$second_blob" >> "$case_dir/stderr"
run_scan
assert_failed "有檔案沒有掃完"

for chunks in missing 0; do
  case_name="allowed hits with chunks $chunks"
  new_case
  with_hit
  allow "$raw"
  if [ "$chunks" = missing ]; then : > "$case_dir/stderr"; else finished_line 0 > "$case_dir/stderr"; fi
  run_scan
  assert_failed "內容不完整"
done

case_name="allowlist matching is truncated"
new_case
with_hit
hit_json "/scan/blobs/$second_blob" >> "$case_dir/stdout"
allow "$raw"
write_command "$case_dir/shims/jq" "for argument in \"\$@\"; do
  if [ \"\$argument\" = --rawfile ]; then
    \"$(command -v jq)\" \"\$@\" > \"\$FAKE_DIR/partial\" || exit
    read -r line < \"\$FAKE_DIR/partial\" && printf '%s\n' \"\$line\"
    exit 0
  fi
done
exec \"$(command -v jq)\" \"\$@\""
run_scan
assert_failed "輸出無法判讀"

# 讓第 $1 次 jq 只輸出第一行並回 0：第 1 次解析命中，第 2 次解析掃描器紀錄。
truncate_jq_call() {
  write_command "$case_dir/shims/jq" "echo >> \"\$FAKE_DIR/calls\"
if [ \"\$(grep -c '' \"\$FAKE_DIR/calls\")\" -eq $1 ]; then
  \"$(command -v jq)\" \"\$@\" > \"\$FAKE_DIR/partial\" || exit
  read -r line < \"\$FAKE_DIR/partial\" && printf '%s\n' \"\$line\"
  exit 0
fi
exec \"$(command -v jq)\" \"\$@\""
}

case_name="parsing hits is truncated"
new_case
with_hit
hit_json "/scan/blobs/$second_blob" 1 SQLServer "$raw-other" >> "$case_dir/stdout"
allow "$raw"
truncate_jq_call 1
run_scan
assert_failed "輸出無法判讀"

case_name="parsing the scanner log is truncated"
new_case
error_line "/scan/blobs/$second_blob" >> "$case_dir/stderr"
truncate_jq_call 2
run_scan
assert_failed "輸出無法判讀"

case_name="another value in the same file"
new_case
with_hit
hit_json "/scan/blobs/$first_blob" 2 SQLServer "$raw-other" >> "$case_dir/stdout"
allow "$raw"
run_scan
assert_equal "$case_name status" "$status" 1
assert_excludes "$case_name" "$output" "掃描通過"
assert_contains "$case_name" "$output" "未豁免的命中：1 筆"
assert_contains "$case_name" "$output" "已豁免 1 筆"

case_name="same value from another detector"
new_case
with_hit
allow "$raw" Postgres
run_scan
assert_equal "$case_name status" "$status" 1
assert_contains "$case_name" "$output" "未豁免的命中：1 筆"

case_name="value with newline"
new_case
hit_json "/scan/blobs/$first_blob" 1 SQLServer 'first\nsecond' > "$case_dir/stdout"
echo 183 > "$case_dir/status"
allow $'first\nsecond'
run_scan
assert_equal "$case_name status" "$status" 0
assert_contains "$case_name" "$output" "已豁免 1 筆"

case_name="allowlist with CRLF and blank lines"
new_case
with_hit
printf '# 說明\r\n\r\n%s:%s  # 測試用假值\r\n' SQLServer "$(sha256_of "$raw")" > "$case_dir/allowlist"
run_scan
assert_equal "$case_name status" "$status" 0

case_name="allowlist is missing"
new_case
rm "$case_dir/allowlist"
run_scan
assert_failed "$case_dir/allowlist"
assert_not_scanned

digest="$(sha256_of "$raw")"
for entry in "short hash=SQLServer:${digest:1}  # reason" \
  "uppercase hash=SQLServer:${digest^^}  # reason" \
  "no reason=SQLServer:$digest" \
  "empty reason=SQLServer:$digest  #   " \
  "empty reason with CRLF=SQLServer:$digest  #"$'\r'; do
  case_name="allowlist ${entry%%=*}"
  new_case
  printf '# header\n%s\n' "${entry#*=}" > "$case_dir/allowlist"
  run_scan
  assert_failed "$case_dir/allowlist" "第 2 行"
  assert_not_scanned
done

# ---- 輸出內容 ----

# 訊息檔第 1 行是純文字前綴，所以第一個分隔行在第 2 行。
message_lines="$(($(git -C "$repo" log --format='====%n%w(0,1,1)%B' | grep -c '') + 1))"

case_name="hits list their location"
new_case
with_hit
hit_json "/scan/text/$second_blob" 3 >> "$case_dir/stdout"
run_scan
assert_equal "$case_name status" "$status" 1
for expected in SQLServer "$(sha256_of "$raw")" '檔案 "app.conf"' "$first_commit" "行 1" '檔案 "notes.txt"' "$second_commit" "行 2"; do
  assert_contains "$case_name" "$output" "$expected"
done
for forbidden in RawV2 Redacted SecretParts db.example.internal; do
  assert_excludes "$case_name" "$output" "$forbidden"
done
assert_no_secret "$case_name" "$output" "$secret"

# 分隔行之後的行屬於該 commit；訊息檔由新到舊排列。
for entry in "3 $second_commit" "$message_lines $first_commit"; do
  case_name="hit in commit message line ${entry%% *}"
  new_case
  hit_json /scan/commit-messages.txt "${entry%% *}" > "$case_dir/stdout"
  echo 183 > "$case_dir/status"
  run_scan
  assert_equal "$case_name status" "$status" 1
  assert_contains "$case_name" "$output" "commit 訊息  commit ${entry#* }"
  assert_contains "$case_name" "$output" "$(sha256_of "$raw")"
  assert_no_secret "$case_name" "$output" "$secret"
done

case_name="hit without line number"
new_case
hit_json "/scan/blobs/$first_blob" null > "$case_dir/stdout"
echo 183 > "$case_dir/status"
run_scan
assert_equal "$case_name status" "$status" 1
assert_contains "$case_name" "$output" "行號不明"
assert_contains "$case_name" "$output" "$first_commit"

for name in "bad name" "::error::x"; do
  case_name="detector name [$name]"
  new_case
  hit_json "/scan/blobs/$first_blob" 1 "$name" > "$case_dir/stdout"
  echo 183 > "$case_dir/status"
  run_scan
  assert_failed "輸出無法判讀"
  assert_excludes "$case_name" "$output" "$name"
done

# 掃描器的任何訊息文字都可能含命中值。stdout 為空的案例單獨存在，轉印 stderr 時才抓得到。
for stream in stdout-and-stderr stderr-only; do
  case_name="scanner fails with secret in $stream"
  new_case
  echo 1 > "$case_dir/status"
  [ "$stream" = stderr-only ] || printf 'panic: %s\n' "$raw" > "$case_dir/stdout"
  printf '{"level":"error","msg":"%s","error":"%s","path":"%s"}\n' "$raw" "$raw" "$raw" > "$case_dir/stderr"
  printf 'panic: %s\n' "$raw" >> "$case_dir/stderr"
  run_scan
  assert_failed "掃描器結束碼 1"
  assert_no_secret "$case_name" "$output" "$secret"
done

case_name="scanner exits 1 after reporting hits"
new_case
with_hit
echo 1 > "$case_dir/status"
run_scan
assert_failed "掃描沒有完成" '檔案 "app.conf"' "$first_commit" "$(sha256_of "$raw")"

case_name="allowed hit is not listed"
new_case
with_hit
hit_json "/scan/blobs/$second_blob" 1 SQLServer "$raw-other" >> "$case_dir/stdout"
allow "$raw"
run_scan
assert_equal "$case_name status" "$status" 1
assert_contains "$case_name" "$output" "$(sha256_of "$raw-other")"
assert_excludes "$case_name" "$output" "$(sha256_of "$raw")"

fake_locate() {
  write_command "$case_dir/shims/git" "for argument in \"\$@\"; do
  case \"\$argument\" in
    --find-object=*) echo >> \"\$FAKE_DIR/lookups\"; $1 ;;
  esac
done
exec \"$real_git\" \"\$@\""
}

case_name="commit of hit is not found"
new_case
with_hit
fake_locate "exit 0"
run_scan
assert_equal "$case_name status" "$status" 1
assert_contains "$case_name" "$output" "blob $first_blob"

case_name="looking up the commit fails"
new_case
with_hit
fake_locate "exit 1"
run_scan
assert_failed "blob $first_blob" "查詢 commit 失敗"

case_name="same blob is looked up once"
new_case
with_hit
hit_json "/scan/blobs/$first_blob" 2 >> "$case_dir/stdout"
fake_locate ":"
run_scan
assert_equal "$case_name lookups" "$(grep -c '' "$case_dir/lookups" 2>/dev/null)" 1
assert_contains "$case_name" "$output" "行 2"

case_name="hit on unusual file name"
new_case
hit_json "/scan/blobs/$weird_blob" > "$case_dir/stdout"
echo 183 > "$case_dir/status"
run_scan "$weird_repo"
assert_equal "$case_name status" "$status" 1
assert_contains "$case_name" "$output" '"a\n::error::b##\u005berror]c"'
assert_excludes "$case_name" "$output" "##["
case $'\n'"$output" in
  *$'\n::'*) report_failure "$case_name: a line starts with ::" ;;
esac

# ---- CI 設定 ----

# 印出 ci.yml 不符合要求的地方；沒有輸出代表符合。
ci_problems() {
  local content triggers push_block permissions job commands required forbidden
  content="$(tr -d '\r' < "$1" | sed -E '/^[[:space:]]*#/d')"
  triggers="$(printf '%s\n' "$content" | awk '/^[^ ]/ { inside = /^on:/; next } inside')"
  push_block="$(printf '%s\n' "$triggers" | awk '/^  [^ ]/ { inside = /^  push:/; next } inside')"
  permissions="$(printf '%s\n' "$content" | awk '/^[^ ]/ { inside = /^permissions:/; next } inside && NF')"
  job="$(printf '%s\n' "$content" | awk '/^  [^ ]/ || /^[^ ]/ { inside = /^  security:/; next } inside')"

  for required in push pull_request workflow_dispatch; do
    printf '%s\n' "$triggers" | grep -qE "^  $required:" || echo "trigger missing: $required"
  done
  printf '%s\n' "$push_block" | grep -qE '^    branches: \[master\]$' || echo "push does not target master"
  for forbidden in paths paths-ignore branches-ignore types; do
    ! printf '%s\n' "$triggers" | grep -qE "(^|[ {,])$forbidden:" || echo "trigger filter: $forbidden"
  done
  [ "$(printf '%s\n' "$triggers" | grep -c 'branches:')" = "$(printf '%s\n' "$push_block" | grep -c 'branches:')" ] ||
    echo "branches outside push"
  [ "$permissions" = "  contents: read" ] || echo "top permissions are not read only"

  for required in 'runs-on: ubuntu-24.04' 'timeout-minutes: 10' 'fetch-depth: 0' 'persist-credentials: false'; do
    printf '%s\n' "$job" | grep -qE "^ +$required\$" || echo "security job lacks: $required"
  done
  for forbidden in 'needs:' 'if:' 'continue-on-error' 'secrets\.' 'permissions:'; do
    ! printf '%s\n' "$job" | grep -qE "(^|[ {])$forbidden" || echo "security job contains: ${forbidden//\\/}"
  done
  commands="$(printf '%s\n' "$job" | sed -nE 's/^ +(- )?run: (.*)$/\2/p')"
  [ "$commands" = $'bash scripts/tests/scan-secrets.test.sh\nbash scripts/tests/scan-secrets-real.test.sh\nbash scripts/scan-secrets.sh' ] ||
    echo "security job commands differ"
}

workflow="$root/.github/workflows/ci.yml"

case_name="ci workflow"
problems="$(ci_problems "$workflow")"
while IFS= read -r problem; do
  [ -z "$problem" ] || report_failure "$case_name: $problem"
done <<< "$problems"

# 檢查本身必須抓得到被改壞的設定。
for entry in "trigger filter: paths-ignore=s/^  pull_request:.*/&\n    paths-ignore: [docs]/" \
  "security job lacks: fetch-depth: 0=/fetch-depth: 0/d" \
  "security job contains: continue-on-error=s/^  security:.*/&\n    continue-on-error: true/"; do
  case_name="ci check rejects ${entry%%=*}"
  sed "${entry#*=}" "$workflow" > "$work/ci-changed.yml"
  assert_contains "$case_name" "$(ci_problems "$work/ci-changed.yml")" "${entry%%=*}"
done

if [ "$failures" -gt 0 ]; then
  echo "  $failures failed"
  exit 1
fi
echo "all assertions passed"
