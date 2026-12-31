#!/usr/bin/env bash
# 假的 docker 驗不出掃描器本身略過哪些內容，所以用真實掃描器掃描拋棄式 repo。需要 Docker。
# 假金鑰在執行時隨機產生，寫進 repo 會被掃描自己命中。失敗訊息只印案例名稱與預期字串，不印腳本輸出。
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

assert_no_secret() {
  local secret
  for secret in "${secrets[@]}"; do
    case "$output" in
      *"$secret"*) report_failure "$1: output leaks a fake secret" ;;
    esac
  done
}

work="$(mktemp -d)" || exit 1
trap 'rm -rf "$work"' EXIT
: > "$work/allowlist"

# 使用者的 hook 或簽章設定不得影響拋棄式 repo。
export GIT_CONFIG_NOSYSTEM=1
export GIT_CONFIG_GLOBAL="$work/gitconfig"
: > "$GIT_CONFIG_GLOBAL"

# 隨機部分只用數字且不含 2048：含英文單字或 2048 時掃描器會當成誤判略過。
secrets=()
new_secret() {
  local password="$RANDOM$RANDOM$RANDOM"
  password="${password//2048/2049}"
  secrets+=("$password")
  connection="Server=db.example.internal;Database=appdb;User Id=sa;Password=$password;"
}

# 每個 repo 都保留一個不含金鑰的檔案。
new_repo() {
  repo="$work/$1"
  git init -q "$repo"
  git -C "$repo" config user.email test@example.com
  git -C "$repo" config user.name test
  git -C "$repo" config core.autocrlf false
  echo readme > "$repo/README"
  commit_all "initial"
}

commit_all() {
  git -C "$repo" add -A
  git -C "$repo" commit -q --allow-empty -m "$1"
  head_commit="$(git -C "$repo" rev-parse HEAD)"
}

remove_and_commit() {
  git -C "$repo" rm -q -- "$1"
  commit_all "remove $1"
}

run_scan() {
  output="$(bash "$script" --repo "$1" --allowlist "$work/allowlist" 2>&1)"
  status=$?
}

assert_status() {
  run_scan "$repo"
  assert_equal "$case_name status" "$status" "$1"
  assert_no_secret "$case_name"
}

assert_file_hit() {
  assert_contains "$case_name" "$output" "檔案 \"$1\"  commit $2  行 $3  SHA-256 "
}

case_name="added then deleted"
new_repo deleted
new_secret
echo "$connection" > "$repo/app.conf"
commit_all "add app.conf"
added="$head_commit"
remove_and_commit app.conf
assert_status 1
assert_file_hit app.conf "$added" 1
deleted_repo="$repo"
deleted_output="$output"

case_name="from a worktree"
git -C "$deleted_repo" worktree add -q "$work/linked" -b linked
run_scan "$work/linked"
assert_equal "$case_name status" "$status" 1
assert_equal "$case_name output matches" "$([ "$output" = "$deleted_output" ] && echo same)" same
assert_no_secret "$case_name"

case_name="from a detached HEAD"
git -C "$deleted_repo" checkout -q --detach
run_scan "$deleted_repo"
assert_equal "$case_name status" "$status" 1
assert_equal "$case_name output matches" "$([ "$output" = "$deleted_output" ] && echo same)" same
assert_no_secret "$case_name"

# 金鑰只存在於合併 commit 自己的變更，兩個分支上的 commit 都沒有。
merge_with_secret() {
  new_repo "$1"
  git -C "$repo" checkout -q -b side
  echo side > "$repo/side.txt"
  commit_all "side"
  git -C "$repo" checkout -q -
  echo main > "$repo/main.txt"
  commit_all "main"
  git -C "$repo" merge -q --no-ff --no-commit side 2> "$work/merge.log"
  new_secret
  echo "$connection" > "$repo/merge.conf"
  commit_all "merge side"
  added="$head_commit"
}

case_name="added only in a merge commit"
merge_with_secret merge
assert_status 1
assert_file_hit merge.conf "$added" 1

case_name="added only in a merge commit then deleted"
merge_with_secret merge-deleted
remove_and_commit merge.conf
assert_status 1
assert_file_hit merge.conf "$added" 1

case_name="added while renaming then deleted"
new_repo rename
seq 1 20 > "$repo/old.conf"
commit_all "add old.conf"
git -C "$repo" mv old.conf new.conf
new_secret
echo "$connection" >> "$repo/new.conf"
commit_all "rename"
added="$head_commit"
remove_and_commit new.conf
assert_status 1
assert_file_hit new.conf "$added" 21

case_name="commit message"
new_repo message
new_secret
commit_all "settings"$'\n\n'"$connection"
added="$head_commit"
commit_all "later"
assert_status 1
assert_contains "$case_name" "$output" "commit 訊息  commit $added  SHA-256 "

# 掃描器在檔案開頭看到 PDF 特徵會略過整個檔案，較新的訊息只要提到它，就會連帶略過所有較舊的訊息。
case_name="commit message after a newer one mentioning PDF"
new_repo message-pdf
new_secret
commit_all "settings"$'\n\n'"$connection"
older="$head_commit"
new_secret
commit_all "validate %PDF-1.7 header"$'\n\n'"$connection"
assert_status 1
assert_contains "$case_name" "$output" "commit 訊息  commit $older  SHA-256 "
assert_contains "$case_name" "$output" "commit 訊息  commit $head_commit  SHA-256 "

case_name="ignore comment"
new_repo ignore
new_secret
echo "$connection // trufflehog:ignore" > "$repo/app.conf"
commit_all "add app.conf"
assert_status 1
assert_file_hit app.conf "$head_commit" 1

# 訊息檔由新到舊排列，較新的大訊息會排在含金鑰的訊息前面。
case_name="deep positions"
new_repo large
new_secret
seq -f 'filler line %g of a large file' 1 9000 > "$repo/large.txt"
echo "$connection" >> "$repo/large.txt"
commit_all "add large.txt"
file_commit="$head_commit"
new_secret
commit_all "settings"$'\n\n'"$connection"
message_commit="$head_commit"
seq -f 'filler line %g of a long commit message' 1 5000 > "$work/long-message"
git -C "$repo" commit -q --allow-empty -F "$work/long-message"
assert_status 1
assert_file_hit large.txt "$file_commit" 9001
assert_contains "$case_name" "$output" "commit 訊息  commit $message_commit  SHA-256 "

# 掃描器依開頭特徵略過這些類型的整個檔案。
case_name="file types skipped by their header"
new_repo types
new_secret
formats=(
  'image.svg=<svg xmlns="http://www.w3.org/2000/svg">'
  'document.pdf=%%PDF-1.7'
  'image.png=\x89PNG\r\n\x1a\n'
  'image.gif=GIF89a'
  'image.jpg=\xff\xd8\xff\xe0\x00\x10JFIF\x00'
  'font.woff2=wOF2\x00\x01\x00\x00'
)
for entry in "${formats[@]}"; do
  printf "${entry#*=}\n" > "$repo/${entry%%=*}"
  echo "$connection" >> "$repo/${entry%%=*}"
done
commit_all "add binary files"
assert_status 1
for entry in "${formats[@]}"; do
  file="${entry%%=*}"
  newlines="$(printf "${entry#*=}\n" | tr -cd '\n' | wc -c)"
  assert_file_hit "$file" "$head_commit" "$((newlines + 1))"
done

case_name="inside gzip"
new_repo gzip
new_secret
echo "$connection" | gzip -n -c > "$repo/data.gz"
commit_all "add data.gz"
assert_status 1
assert_contains "$case_name" "$output" "檔案 \"data.gz\"  commit $head_commit  "

case_name="corrupt gzip"
new_repo corrupt
{
  echo data | gzip -n -c | head -c 10
  printf '\xff%.0s' {1..64}
} > "$repo/broken.gz"
commit_all "add broken.gz"
assert_status 2
assert_contains "$case_name" "$output" "有檔案沒有掃完"
assert_contains "$case_name" "$output" "檔案 \"broken.gz\"  commit $head_commit"

# commit 訊息提到 sonarqube 時，下一行若是 40 位 SHA 會被當成金鑰，分隔行因此不放 SHA。
case_name="clean repository"
new_repo clean
commit_all "older"
commit_all "configure sonarqube"
commit_all "newer"
assert_status 0
assert_contains "$case_name" "$output" "掃描通過"

case_name="unreachable branch"
new_repo unreachable
git -C "$repo" checkout -q -b other
new_secret
echo "$connection" > "$repo/app.conf"
commit_all "add app.conf"
git -C "$repo" checkout -q -
assert_status 0
assert_contains "$case_name" "$output" "掃描通過"

if [ "$failures" -gt 0 ]; then
  echo "  $failures failed"
  exit 1
fi
echo "all assertions passed"
