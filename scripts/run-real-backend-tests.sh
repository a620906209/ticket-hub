#!/usr/bin/env bash
# 以用完即刪的真實後端環境執行瀏覽器測試（real-backend-timeout-tests design.md 決策 1）。
# 用法：bash scripts/run-real-backend-tests.sh [timeout|gateway|reload|poster]，不給參數為全部。
set -uo pipefail

cd "$(dirname "$0")/.." || exit 1

readonly PROJECT_NAME="projectc-real-backend"
readonly COMPOSE_FILE="deploy/docker-compose.real-backend.yml"
readonly LOCK_NAME="projectc-real-backend-lock"
readonly ARTIFACTS_DIR="web/node_modules/.tmp/real-backend-test-results"

# 清除指令會被貼到 PowerShell 或 bash 執行，Windows 上的路徑必須是 C:/ 形式。
displayed_root="$(pwd)"
if command -v cygpath >/dev/null 2>&1; then displayed_root="$(cygpath -m "$displayed_root")"; fi

print_usage() {
  echo "用法：bash scripts/run-real-backend-tests.sh [timeout|gateway|reload|poster]（不給參數為全部）"
}

fail() {
  echo "錯誤：$1" >&2
  exit 1
}

# 組別只接受固定清單的值，之後傳給 Playwright 的一定是清單內的字串。
test_group=""
if [ "$#" -gt 0 ]; then
  case "$#:$1" in
    1:timeout | 1:gateway | 1:reload | 1:poster) test_group="$1" ;;
    *)
      print_usage >&2
      fail "不認得的組別：$*"
      ;;
  esac
fi

# 在建立任何資源前檢查：非數字進到算術展開時，會到服務啟動後才中止，字串也可能被當成運算式執行。
ready_timeout_seconds="${REAL_BACKEND_READY_TIMEOUT_SECONDS:-120}"
[[ "$ready_timeout_seconds" =~ ^[1-9][0-9]*$ ]] || fail "REAL_BACKEND_READY_TIMEOUT_SECONDS 必須是正整數。"

docker info >/dev/null 2>&1 || fail "無法使用 Docker，請先啟動 Docker Desktop。"
[ -d web/node_modules ] || fail "缺少 web/node_modules，請先執行：npm --prefix web ci"
# 實際啟動一次而非只看執行檔路徑：headless 模式用的是另一個 headless shell，路徑檢查會誤判。
(cd web && node -e "require('@playwright/test').chromium.launch().then((browser) => browser.close()).catch((error) => { console.error(error.message); process.exit(1) })") ||
  fail "無法啟動 Chromium，請先安裝：cd web && npx playwright install chromium"

compose() { docker compose -p "$PROJECT_NAME" -f "$COMPOSE_FILE" "$@"; }

# 長度不符視為失敗：亂數來源壞掉時可能只回傳空字串而結束碼仍為 0。
generate_secret() { # <位元組數>
  local secret
  secret="$(od -An -N"$1" -tx1 /dev/urandom | tr -d ' \n')" || return 1
  [ "${#secret}" -eq "$(($1 * 2))" ] || return 1
  printf '%s' "$secret"
}

# 指令不依賴任何環境變數與目前目錄，使用者可在新的終端機逐字貼上。
print_cleanup_instructions() {
  local compose_command="docker compose -p $PROJECT_NAME -f '$displayed_root/$COMPOSE_FILE'"
  cat >&2 <<INSTRUCTIONS
清除方式（先確認沒有另一次執行正在進行，以下指令會刪掉它的環境與鎖）：
  $compose_command unpause api
  $compose_command --profile migrate down -v --remove-orphans
  docker container rm -v $LOCK_NAME
測試產物目錄（仍存在時請手動刪除，失敗時的頁面快照可能含密碼）：$displayed_root/$ARTIFACTS_DIR
INSTRUCTIONS
}

release_lock() { docker container rm -v "$lock_id" >/dev/null; }
# 拒絕時只移除自己剛建立的鎖（由 cleanup 處理），不對環境做任何動作：那是別次執行的資源。
refuse() {
  echo "錯誤：$1" >&2
  print_cleanup_instructions
  exit 1
}

# 任一步失敗就保留鎖：鎖還在，下一次執行才不會在殘留的環境上開始。
remove_environment() {
  # 暫停中的容器無法被移除；沒有暫停時 unpause 會失敗，屬正常情況。
  compose unpause api >/dev/null 2>&1
  local is_removed=0
  # Windows 的 docker 是原生程式，清除中再按 Ctrl+C 仍會收到（bash 的忽略擋不住），因此失敗時重做一次。
  compose --profile migrate down -v --remove-orphans ||
    compose --profile migrate down -v --remove-orphans || { echo "錯誤：清除測試環境失敗。" >&2; is_removed=1; }
  rm -rf -- "$ARTIFACTS_DIR" || { echo "錯誤：刪除測試產物目錄失敗。" >&2; is_removed=1; }
  [ "$is_removed" -eq 0 ] || return 1
  release_lock || { echo "錯誤：無法移除執行鎖。" >&2; return 1; }
}

current_step=""
lock_id=""
is_environment_owned=0
cleanup() {
  local status=$?
  # 清除到一半再被中斷會留下半套環境；bash 的子程序會繼承這個忽略。
  trap '' INT TERM
  [ "$status" -eq 0 ] || [ -z "$current_step" ] || echo "失敗的步驟：${current_step}" >&2
  if [ "$is_environment_owned" -eq 1 ]; then
    if ! remove_environment; then
      [ "$status" -ne 0 ] || status=1
      print_cleanup_instructions
    fi
  elif [ -n "$lock_id" ]; then
    release_lock || { echo "錯誤：無法移除執行鎖。" >&2; print_cleanup_instructions; }
  fi
  exit "$status"
}
on_interrupt() { # <結束碼>
  echo "已中斷${current_step:+（步驟：${current_step}）}" >&2
  current_step=""
  exit "$1"
}
trap cleanup EXIT
trap 'on_interrupt 130' INT
trap 'on_interrupt 143' TERM

# 機密每次重新產生，只經環境變數傳給 compose 與測試，不寫入檔案也不顯示。
fail_secret() { fail "無法產生隨機機密，未建置任何映像。"; }
REAL_BACKEND_POSTGRES_PASSWORD="$(generate_secret 24)" || fail_secret
REAL_BACKEND_JWT_SIGNING_KEY="$(generate_secret 32)" || fail_secret
REAL_BACKEND_TICKET_SIGNING_KEY="$(generate_secret 32)" || fail_secret
admin_password_random="$(generate_secret 16)" || fail_secret
# 前綴讓密碼固定含大小寫字母與數字，符合產品的密碼強度規則。
REAL_BACKEND_ADMIN_PASSWORD="Aa1${admin_password_random}"
REAL_BACKEND_ADMIN_EMAIL="admin@real-backend.example.test"
REAL_BACKEND_POSTGRES_USER="real_backend"
REAL_BACKEND_POSTGRES_DB="real_backend"
export REAL_BACKEND_POSTGRES_USER REAL_BACKEND_POSTGRES_DB REAL_BACKEND_POSTGRES_PASSWORD \
  REAL_BACKEND_JWT_SIGNING_KEY REAL_BACKEND_TICKET_SIGNING_KEY REAL_BACKEND_ADMIN_EMAIL REAL_BACKEND_ADMIN_PASSWORD

# 以固定名稱的未啟動容器當鎖：同名只有一次建立得成功，即使先到的執行還在建置映像、尚無任何專案資源。
if ! create_output="$(docker container create --pull never --name "$LOCK_NAME" redis:7-alpine 2>&1)"; then
  case "$create_output" in
    *"is already in use"*)
      echo "錯誤：另一次執行正在進行，或前次執行的鎖沒有移除。" >&2
      print_cleanup_instructions
      exit 1
      ;;
    *) fail "無法建立執行鎖（缺少映像時請自行執行 docker pull redis:7-alpine）：$create_output" ;;
  esac
fi
lock_id="${create_output##*$'\n'}"

for query in "container ls -a" "network ls" "volume ls"; do
  # shellcheck disable=SC2086 # query 是固定的子指令字串，需要分詞。
  found="$(docker $query -q --filter "label=com.docker.compose.project=$PROJECT_NAME")" ||
    refuse "無法查詢既有的測試資源。"
  [ -z "$found" ] || refuse "已有同名的測試環境（可能是前次執行被強制終止）。"
done

is_environment_owned=1

service_url() { # <服務名稱>
  local address
  address="$(compose port "$1" 8080 | tr -d '\r')" || return 1
  [[ "$address" == 127.0.0.1:* ]] || return 1
  printf 'http://%s' "$address"
}
probe() { curl -s --noproxy '*' -o /dev/null -m 5 -w '%{http_code} %{content_type}' "$1"; }
# api 只能直接檢查：web 的 nginx 對 /api/ 以外的任何路徑都回首頁的 200。
is_ready() {
  [[ "$(probe "$api_url/health/ready")" == "200 "* ]] &&
    [[ "$(probe "$REAL_BACKEND_WEB_URL/api/events")" == "200 application/"*json* ]] &&
    [[ "$(probe "$REAL_BACKEND_WEB_DIRECT_URL/api/events")" == "200 application/"*json* ]]
}

current_step="建置映像"
compose --profile migrate build || exit 1
current_step="migration"
compose --profile migrate run --rm migrator || exit 1
current_step="啟動服務"
compose up -d api web web-direct || exit 1

current_step="等待就緒"
api_url="$(service_url api)" || fail "取不到 api 的對外位址"
REAL_BACKEND_WEB_URL="$(service_url web)" || fail "取不到 web 的對外位址"
REAL_BACKEND_WEB_DIRECT_URL="$(service_url web-direct)" || fail "取不到 web-direct 的對外位址"
export REAL_BACKEND_WEB_URL REAL_BACKEND_WEB_DIRECT_URL
ready_deadline=$((SECONDS + ready_timeout_seconds))
until is_ready; do
  [ "$SECONDS" -lt "$ready_deadline" ] || fail "服務未就緒（上限 ${ready_timeout_seconds} 秒）"
  sleep 1
done

current_step="執行測試"
npm --prefix web run test:real-backend ${test_group:+-- "--project=$test_group"} || exit 1
# 清除由 cleanup 執行，清除失敗時結束碼改為非 0。
current_step=""
