#!/usr/bin/env bash
# list-taken-down-posters.sh 的自我測試：以替代的執行前綴模擬資料庫，不需要 Docker。
# 重點是「查詢沒有完整執行」不得被回報成「沒有已下架的海報」，否則回滾後下架的海報會重新顯示。
# 用法：bash scripts/tests/list-taken-down-posters.test.sh
set -uo pipefail

cd "$(dirname "$0")/../.."
fixture=".tmp-list-taken-down-posters"
trap 'rm -rf "$fixture"' EXIT
mkdir -p "$fixture/bin"
failures=0

# 替代指令：記下收到的 stdin 與參數，再依環境變數印出內容與結束。
cat > "$fixture/fake" <<'FAKE'
cat > "$FAKE_DIR/stdin"
printf '%s\n' "$@" > "$FAKE_DIR/args"
printf '%b' "${FAKE_OUT:-}"
[ -z "${FAKE_ERR:-}" ] || echo "$FAKE_ERR" >&2
exit "${FAKE_STATUS:-0}"
FAKE
export FAKE_DIR="$fixture"

row='11111111-1111-1111-1111-111111111111\t測試活動\t2030-01-02T03:04:05.000000Z\thttps://example.com/p.png\n'
empty_text='沒有已下架的海報'

fail() { echo "FAIL: $1"; cat "$fixture/out.txt"; failures=1; }

assert_status() { # <描述> <預期結束碼> <實際結束碼> <輸出必須含有的文字>
  if [ "$3" -ne "$2" ]; then
    fail "$1（預期 $2，實際 $3）"
  elif ! grep -qF -- "$4" "$fixture/out.txt"; then
    fail "$1（輸出缺少「$4」）"
  elif [ "$2" -ne 0 ] && grep -qF -- "$empty_text" "$fixture/out.txt"; then
    fail "$1（不該出現「$empty_text」）"
  else
    echo "PASS: $1"
  fi
}

expect() { # <描述> <預期結束碼> <輸出必須含有的文字> <FAKE_OUT> [FAKE_STATUS] [FAKE_ERR]
  FAKE_OUT="$4" FAKE_STATUS="${5:-0}" FAKE_ERR="${6:-}" \
    bash scripts/list-taken-down-posters.sh -- bash "$fixture/fake" > "$fixture/out.txt" 2>&1
  assert_status "$1" "$2" $? "$3"
}

expect "有符合的活動時列出並回 2" 2 '測試活動' "$row#END\t1\n"
expect "有符合的活動時印出網址" 2 'https://example.com/p.png' "$row#END\t1\n"
expect "印出實際使用的執行前綴" 2 "執行前綴：bash $fixture/fake" "$row#END\t1\n"
expect "只有筆數 0 的完成標記時回 0" 0 "$empty_text" '#END\t0\n'
expect "指令成功但沒有任何輸出" 1 '查詢沒有任何結果' ''
expect "有資料但缺完成標記" 1 '缺少完成標記' "$row"
expect "筆數與清單列數不符" 1 '筆數不符' "$row#END\t2\n"
expect "指令失敗時顯示該指令的錯誤訊息" 1 'psql: error: connection refused' '' 2 'psql: error: connection refused'
expect "指令失敗時回報查詢失敗" 1 '查詢失敗' '' 2 'psql: error: connection refused'
expect "輸出部分內容後才失敗" 1 'server closed the connection' "$row#END\t1\n" 3 'server closed the connection'

bash scripts/list-taken-down-posters.sh -- no-such-command-for-posters > "$fixture/out.txt" 2>&1
assert_status "執行前綴不存在" 1 $? 'no-such-command-for-posters: command not found'

bash scripts/list-taken-down-posters.sh kubectl > "$fixture/out.txt" 2>&1
assert_status "執行前綴沒有放在 -- 之後" 1 $? '用法'

FAKE_OUT='#END\t0\n' bash scripts/list-taken-down-posters.sh -- bash "$fixture/fake" > "$fixture/out.txt" 2>&1
if cmp -s "$fixture/stdin" scripts/sql/list-taken-down-posters.sql; then
  echo "PASS: 送進去的內容就是查詢檔"
else
  fail "送進去的內容與查詢檔不同"
fi
for setting in 'ON_ERROR_STOP=1' ' -q ' ' -X ' ' -A ' ' -t ' '-F "$(printf "\t")"'; do
  if grep -qF -- "$setting" "$fixture/args"; then
    echo "PASS: psql 參數含 $setting"
  else
    echo "FAIL: psql 參數缺少 $setting"; cat "$fixture/args"; failures=1
  fi
done
if grep -q '^\\' scripts/sql/list-taken-down-posters.sql; then
  echo "FAIL: 查詢檔含 psql 中介指令（資料庫測試共用同一個檔案）"; failures=1
else
  echo "PASS: 查詢檔不含 psql 中介指令"
fi

# 預設執行前綴：以 PATH 上的替代 docker 確認實際呼叫的指令。
cp "$fixture/fake" "$fixture/bin/docker"
chmod +x "$fixture/bin/docker"
sed -i '1i #!/usr/bin/env bash' "$fixture/bin/docker"
FAKE_OUT='#END\t0\n' PATH="$PWD/$fixture/bin:$PATH" bash scripts/list-taken-down-posters.sh > "$fixture/out.txt" 2>&1
assert_status "預設執行前綴" 0 $? '執行前綴：docker compose exec -T db'
if [ "$(head -n 4 "$fixture/args" | tr '\n' ' ')" = "compose exec -T db " ]; then
  echo "PASS: 預設以 docker compose exec -T db 執行"
else
  echo "FAIL: 預設指令不符"; cat "$fixture/args"; failures=1
fi

[ "$failures" -eq 0 ] && echo "ALL PASSED" || { echo "SOME FAILED"; exit 1; }
