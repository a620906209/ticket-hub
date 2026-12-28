#!/usr/bin/env bash
# 回滾到不認得海報下架的版本前，列出回滾後會重新顯示的海報。只讀取，不修改資料，不輸出下架原因。
#
# 用法：
#   bash scripts/list-taken-down-posters.sh                      # 開發用 compose（預設前綴：docker compose exec -T db）
#   bash scripts/list-taken-down-posters.sh -- <執行前綴...>     # 例如 -- kubectl exec -i -n projectc deploy/db --
#
# 結束碼：0 沒有已下架的海報；2 有，清單印在上面；1 無法確認查詢已完整執行。
# 查詢失敗絕不能回 0：漏了 kubectl exec -i 時 psql 讀不到查詢仍會以 0 結束，因此要求最後一列是完成標記且筆數相符。
set -uo pipefail

die() { echo "錯誤：$1" >&2; exit 1; }

prefix=(docker compose exec -T db)
if [ "$#" -gt 0 ]; then
  [ "$1" = "--" ] && [ "$#" -gt 1 ] || die "用法：bash scripts/list-taken-down-posters.sh [-- <執行前綴...>]"
  shift
  prefix=("$@")
fi

query="$(dirname "$0")/sql/list-taken-down-posters.sql"
[ -r "$query" ] || die "找不到查詢檔 $query"

# 印出前綴，避免漏帶參數時查到另一個環境的資料庫而不自知。
echo "執行前綴：${prefix[*]}"

# 帳號與資料庫名稱由容器自己的環境變數展開，這裡不接觸密碼。
output=$("${prefix[@]}" sh -c 'exec psql -X -q -A -t -F "$(printf "\t")" -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < "$query")
status=$?
output=${output//$'\r'/}

if [ "$status" -ne 0 ]; then
  [ -z "$output" ] || printf '%s\n' "$output" >&2
  die "查詢失敗（執行指令結束碼 $status），錯誤訊息見上方。"
fi
[ -n "$output" ] || die "查詢沒有任何結果：查詢內容可能沒有送進資料庫容器（kubectl exec 需要 -i）。"

mapfile -t lines <<< "$output"
count=$(( ${#lines[@]} - 1 ))
marker=$'^#END\t([0-9]+)$'
[[ "${lines[$count]}" =~ $marker ]] || die "查詢結果缺少完成標記，輸出可能中途截斷。"
[ "${BASH_REMATCH[1]}" -eq "$count" ] || die "查詢結果筆數不符（完成標記 ${BASH_REMATCH[1]}，清單 $count 列）。"

if [ "$count" -eq 0 ]; then
  echo "沒有已下架的海報。"
  exit 0
fi

printf '活動 Id\t名稱\t下架時間（UTC）\t海報網址\n'
printf '%s\n' "${lines[@]:0:$count}"
echo "共 $count 個活動的海報已下架，回滾到不認得海報下架的版本後會重新顯示。"
exit 2
