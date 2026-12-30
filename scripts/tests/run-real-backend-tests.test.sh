#!/usr/bin/env bash
# run-real-backend-tests.sh 的自我測試：在暫存目錄建假的專案樹，docker／npm／node／curl（亂數來源與刪除指令視案例）都以 PATH 上的替代指令取代，
# 不需要 Docker、web/node_modules 或瀏覽器。重點是「沒有清乾淨」或「沒有完整執行」不得被回報成成功，
# 以及被拒絕時不得動到別次執行的環境。
# 用法：bash scripts/tests/run-real-backend-tests.test.sh
# 開啟 job control：非互動 bash 以 & 啟動的程序會忽略 SIGINT，受測腳本的 trap INT 就永遠不會執行。
set -um

source_script="$(cd "$(dirname "$0")/.." && pwd)/run-real-backend-tests.sh"
tmp_root="$(mktemp -d)"
trap 'rm -rf "$tmp_root"' EXIT
fake_bin="$tmp_root/bin"
mkdir -p "$fake_bin"
readonly MAX_PARALLEL_CASES=8

write_fake() { # <名稱>，內容由 stdin 提供
  { echo '#!/usr/bin/env bash'; cat; } > "$fake_bin/$1"
  chmod +x "$fake_bin/$1"
}

# 替代指令共用：FAKE_FAIL 列出要失敗的步驟；FAKE_BLOCK 指定要停住的步驟，直到測試建立 release 檔。
cat > "$fake_bin/common" <<'FAKE'
fails() { case " ${FAKE_FAIL:-} " in *" $1 "*) return 0 ;; esac; return 1; }
block_if() {
  [ "${FAKE_BLOCK:-}" = "$1" ] || return 0
  # 明確 trap：訊號落在兩次 sleep 之間時，bash 可能丟掉它而繼續等。受測腳本忽略訊號時（清除中）繼承到的忽略無法被 trap 覆蓋。
  trap 'exit 130' INT
  trap 'exit 143' TERM
  : > "$FAKE_DIR/blocked"
  for ((tick = 0; tick < 300; tick++)); do [ -e "$FAKE_DIR/release" ] && break; sleep 0.1; done
  echo "completed $1" >> "$FAKE_CALLS"
}
FAKE

write_fake docker <<'FAKE'
. "${0%/*}/common"
echo "docker $*" >> "$FAKE_CALLS"
case "$1 ${2:-}" in
  "info "*) fails info && { echo "Cannot connect to the Docker daemon" >&2; exit 1; } ;;
  "container create")
    fails lock && { echo "Error response from daemon: No such image: redis:7-alpine" >&2; exit 1; }
    # mkdir 是原子操作，模擬 Docker 對同名容器只讓一次建立成功。
    mkdir "$FAKE_DIR/lock" 2>/dev/null || {
      echo 'Error response from daemon: Conflict. The container name "/projectc-real-backend-lock" is already in use by container "abc".' >&2
      exit 1
    }
    echo lock-id-123
    ;;
  "container rm")
    fails lock_rm && exit 1
    [ "${!#}" = lock-id-123 ] && rmdir "$FAKE_DIR/lock"
    ;;
  "container ls" | "network ls" | "volume ls")
    block_if "ls_$1"
    fails "ls_$1" && { echo "Error response from daemon: query failed" >&2; exit 1; }
    case " ${FAKE_RESIDUE:-} " in *" $1 "*) echo "leftover-$1" ;; esac
    ;;
  "compose "*)
    shift
    while :; do case "$1" in -p | -f | --profile) shift 2 ;; *) break ;; esac; done
    [ "$1" != build ] || env | grep '^REAL_BACKEND_' | sort > "$FAKE_DIR/env"
    block_if "$1"
    # 模擬 Windows 上清除中再按 Ctrl+C：原生的 docker 不受 bash 的忽略保護，第一次 down 被中斷。
    if [ "$1" = down ] && [ -n "${FAKE_DOWN_INTERRUPTED_ONCE:-}" ] && [ ! -e "$FAKE_DIR/down_interrupted" ]; then
      : > "$FAKE_DIR/down_interrupted"; exit 130
    fi
    fails "$1" && { echo "fake $1 failed" >&2; exit 1; }
    if [ "$1" = port ]; then
      case "$2" in api) echo 127.0.0.1:18001 ;; web) echo 127.0.0.1:18002 ;; web-direct) echo 127.0.0.1:18003 ;; esac
    fi
    ;;
esac
exit 0
FAKE

write_fake node <<'FAKE'
[ -z "${FAKE_NO_CHROMIUM:-}" ] || { echo "Executable does not exist" >&2; exit 1; }
FAKE

write_fake npm <<'FAKE'
. "${0%/*}/common"
echo "npm $*" >> "$FAKE_CALLS"
mkdir -p web/node_modules/.tmp/real-backend-test-results
echo snapshot > web/node_modules/.tmp/real-backend-test-results/error-context.md
env | grep '^REAL_BACKEND_' | sort > "$FAKE_DIR/env_test"
block_if test
fails test && exit 1
exit 0
FAKE

# web 的 nginx 只代理 /api/，其他路徑一律回首頁的 200，所以 web 埠的 /health/ready 也回 200。
write_fake curl <<'FAKE'
url="${!#}"
echo "curl $url" >> "$FAKE_CALLS"
case "$url" in
  *:18001/health/ready)
    status="${FAKE_API_STATUS:-200}"
    if [ -n "${FAKE_API_FAILS_ONCE:-}" ] && [ ! -e "$FAKE_DIR/api_probed" ]; then status=503; : > "$FAKE_DIR/api_probed"; fi
    printf '%s application/json' "$status"
    ;;
  *:18002/api/events) printf '200 %s' "${FAKE_WEB_TYPE:-application/json; charset=utf-8}" ;;
  *:18003/api/events) printf '200 %s' "${FAKE_DIRECT_TYPE:-application/json; charset=utf-8}" ;;
  *) printf '200 text/html' ;;
esac
FAKE

# 只記錄並攔截產物目錄的刪除；不用 chmod 製造失敗，容器內以 root 執行時擋不住。
write_fake rm <<'FAKE'
. "${0%/*}/common"
case "$*" in
  *real-backend-test-results*)
    echo "rm $*" >> "$FAKE_CALLS"
    fails rm && { echo "rm: cannot remove: Device or resource busy" >&2; exit 1; }
    ;;
esac
exec /usr/bin/rm "$@"
FAKE

mkdir -p "$tmp_root/od_empty" "$tmp_root/od_fails"
printf '#!/usr/bin/env bash\nexit 0\n' > "$tmp_root/od_empty/od"
printf '#!/usr/bin/env bash\necho "od: read error" >&2\nexit 1\n' > "$tmp_root/od_fails/od"
chmod +x "$tmp_root/od_empty/od" "$tmp_root/od_fails/od"

# ---- 案例共用 ----
new_project() {
  mkdir -p "$case_dir/project/scripts" "$case_dir/project/web/node_modules" "$case_dir/state"
  cp "$source_script" "$case_dir/project/scripts/"
  project="$case_dir/project"
  calls="$case_dir/calls"
  output="$case_dir/out"
  : > "$calls"
}

# 以 exec 取代 subshell，背景啟動時 $! 就是受測腳本本身，訊號可送到它的 process group。
start_script() {
  PATH="${EXTRA_PATH:+$EXTRA_PATH:}$fake_bin:$PATH" FAKE_DIR="$case_dir/state" FAKE_CALLS="$calls" \
    REAL_BACKEND_READY_TIMEOUT_SECONDS="${READY_TIMEOUT:-1}" \
    exec bash "$project/scripts/run-real-backend-tests.sh" "$@" > "$output" 2>&1
}

run_script() {
  (start_script "$@")
  status=$?
  echo "$status" > "$case_dir/status"
}

report() { # <描述> <0 為通過>
  if [ "$2" -eq 0 ]; then
    echo "PASS: $case_name：$1"
  else
    echo "FAIL: $case_name：$1（結束碼 ${status:-無}）"
    sed 's/^/    | /' "$output" | tail -n 15
    sed 's/^/    > /' "$calls" | tail -n 15
  fi
}

check_failed() { [ "$status" -ne 0 ]; report "以非 0 結束" $?; }
check_succeeded() { [ "$status" -eq 0 ]; report "以 0 結束" $?; }
# 斷言只用 bash 內建指令：Windows 上每啟動一個程序約數十毫秒，幾百個斷言各叫一次 grep 會拖慢整體。
find_call() { # <正規表示式>；找到時把行號放進 found_at
  local line number=0
  found_at=""
  while IFS= read -r line; do
    number=$((number + 1))
    [[ "$line" =~ $1 ]] && { found_at=$number; return 0; }
  done < "$calls"
  return 1
}
check_output() {
  local content
  IFS= read -r -d '' content < "$output"
  [[ "$content" == *"$1"* ]]
  report "輸出含「$1」" $?
}
check_no_call() { ! find_call "$1"; report "沒有呼叫 $1" $?; }
check_call() { find_call "$1"; report "有呼叫 $1" $?; }
check_order() {
  local first
  find_call "$1"
  first=$found_at
  find_call "$2"
  [ -n "$first" ] && [ -n "$found_at" ] && [ "$first" -lt "$found_at" ]
  report "呼叫順序 $1 在 $2 之前" $?
}

# ---- 1.1 組別檢查與前置檢查 ----
check_group_rejected() {
  check_failed
  for group in timeout gateway reload poster; do check_output "$group"; done
  check_no_call '^docker'
}
case_unknown_group() { new_project; run_script everything; check_group_rejected; }
case_empty_group() { new_project; run_script ""; check_group_rejected; }
case_two_groups() { new_project; run_script timeout gateway; check_group_rejected; }

check_nothing_created() {
  check_failed
  check_no_call 'container create'
  check_no_call 'compose'
}
case_docker_unavailable() {
  new_project
  add_previous_artifacts
  FAKE_FAIL=info run_script
  check_nothing_created
  check_artifacts_kept
  check_output "無法使用 Docker"
}
case_missing_node_modules() {
  new_project
  rmdir "$project/web/node_modules"
  run_script
  check_nothing_created
  check_output "缺少 web/node_modules"
  check_output "npm --prefix web ci"
}
case_missing_chromium() {
  new_project
  add_previous_artifacts
  FAKE_NO_CHROMIUM=1 run_script
  check_nothing_created
  check_artifacts_kept
  check_output "無法啟動 Chromium"
  check_output "npx playwright install chromium"
}

# ---- 1.2 已有同名環境或另一次執行時拒絕 ----
# 與受測腳本相同的路徑轉換：清除指令要能貼到 PowerShell，Windows 上必須是 C:/ 形式。
displayed_root() {
  if command -v cygpath >/dev/null 2>&1; then cygpath -m "$project"; else (cd "$project" && pwd); fi
}

check_cleanup_instructions() {
  local root compose
  root="$(displayed_root)"
  compose="docker compose -p projectc-real-backend -f '$root/deploy/docker-compose.real-backend.yml'"
  check_output "先確認沒有另一次執行正在進行"
  for command_line in "$compose unpause api" "$compose --profile migrate down -v --remove-orphans" "docker container rm -v projectc-real-backend-lock"; do
    grep -qxF -- "  $command_line" "$output"
    report "逐行顯示指令「$command_line」" $?
  done
  check_output "$root/web/node_modules/.tmp/real-backend-test-results"
}

add_previous_artifacts() {
  artifacts="$project/web/node_modules/.tmp/real-backend-test-results"
  mkdir -p "$artifacts"
  : > "$artifacts/from-another-run"
}

check_environment_untouched() {
  check_no_call 'compose .* down'
  check_no_call 'compose .* unpause'
  check_no_call 'compose .* up'
  check_no_call 'compose .* build'
}

check_refused() {
  check_failed
  check_cleanup_instructions
  check_environment_untouched
  [ ! -d "$case_dir/state/lock" ]
  report "移除自己建立的鎖" $?
  check_artifacts_kept
}

check_artifacts_kept() {
  [ -e "$artifacts/from-another-run" ]
  report "沒有刪除產物目錄" $?
}

run_with_residue() { new_project; add_previous_artifacts; FAKE_RESIDUE="$1" run_script; check_refused; }
case_residue_containers() {
  run_with_residue container
  check_call '^docker container ls -a .*label=com.docker.compose.project=projectc-real-backend'
}
case_residue_networks() {
  run_with_residue network
  check_call '^docker network ls .*label=com.docker.compose.project=projectc-real-backend'
}
case_residue_volumes() {
  run_with_residue volume
  check_call '^docker volume ls .*label=com.docker.compose.project=projectc-real-backend'
}
run_with_failing_query() { new_project; add_previous_artifacts; FAKE_FAIL="ls_$1" run_script; check_refused; }
case_container_query_fails() { run_with_failing_query container; }
case_network_query_fails() { run_with_failing_query network; }
case_volume_query_fails() { run_with_failing_query volume; }

case_lock_cannot_be_created() {
  new_project
  add_previous_artifacts
  FAKE_FAIL=lock run_script
  check_failed
  check_output "No such image: redis:7-alpine"
  check_environment_untouched
  check_no_call 'container rm'
  check_call '^docker container create --pull never --name projectc-real-backend-lock redis:7-alpine$'
  check_artifacts_kept
}

wait_for_file() {
  for _ in $(seq 1 100); do [ -e "$1" ] && return 0; sleep 0.1; done
  return 1
}

case_second_run_while_building() {
  new_project
  FAKE_BLOCK=build run_script &
  local first_pid=$!
  wait_for_file "$case_dir/state/blocked"
  report "第一次執行停在 build" $?
  local first_calls="$calls" first_output="$output"
  calls="$case_dir/calls2" output="$case_dir/out2"
  : > "$calls"
  run_script
  check_failed
  check_cleanup_instructions
  check_environment_untouched
  check_no_call 'container rm'
  [ -d "$case_dir/state/lock" ]
  report "第一次執行的鎖仍在" $?
  calls="$first_calls" output="$first_output"
  : > "$case_dir/state/release"
  wait "$first_pid"
  # 背景的 run_script 在 subshell 內，status 變數帶不回來，改讀它寫下的檔案。
  status="$(cat "$case_dir/status")"
  check_succeeded
  check_order 'compose .* down -v' '^docker container rm -v lock-id-123$'
}

# ---- 1.3 就緒檢查、失敗與中斷時的恢復與清除 ----
readonly COMPOSE_PREFIX='docker compose -p projectc-real-backend -f deploy/docker-compose.real-backend.yml'

check_compose_arguments() {
  [ -n "$(grep '^docker compose ' "$calls")" ] && ! grep '^docker compose ' "$calls" | grep -qvF -- "$COMPOSE_PREFIX "
  report "所有 compose 呼叫都帶固定的專案名與檔案" $?
  check_no_call 'compose .* config'
}

check_cleaned() {
  check_call "^$COMPOSE_PREFIX unpause api$"
  check_call "^$COMPOSE_PREFIX --profile migrate down -v --remove-orphans$"
  check_order ' unpause api$' ' down -v '
  check_order ' down -v ' '^rm .*real-backend-test-results'
  check_order '^rm .*real-backend-test-results' '^docker container rm -v lock-id-123$'
  [ ! -e "$artifacts" ]
  report "產物目錄已刪除" $?
  [ ! -d "$case_dir/state/lock" ]
  report "鎖已移除" $?
}

new_project_with_artifacts() { new_project; add_previous_artifacts; }

case_success_cleans_up() {
  new_project_with_artifacts
  run_script
  check_succeeded
  check_cleaned
  check_compose_arguments
  check_call '^npm --prefix web run test:real-backend$'
}
case_selected_group() {
  new_project_with_artifacts
  run_script gateway
  check_succeeded
  check_call '^npm --prefix web run test:real-backend -- --project=gateway$'
}

check_step_failed() { # <步驟名稱>
  check_failed
  check_output "失敗的步驟：$1"
  check_cleaned
  check_compose_arguments
}
case_build_fails() { new_project_with_artifacts; FAKE_FAIL=build run_script; check_step_failed "建置映像"; check_no_call '^npm'; }
case_migration_fails() { new_project_with_artifacts; FAKE_FAIL=run run_script; check_step_failed "migration"; check_no_call '^npm'; }
case_start_fails() { new_project_with_artifacts; FAKE_FAIL=up run_script; check_step_failed "啟動服務"; check_no_call '^npm'; }
case_tests_fail() { new_project_with_artifacts; FAKE_FAIL=test run_script; check_step_failed "執行測試"; }

check_not_ready() {
  check_step_failed "等待就緒"
  check_output "服務未就緒"
  check_no_call '^npm'
}
case_api_not_ready() {
  new_project_with_artifacts
  FAKE_API_STATUS=503 run_script
  check_not_ready
  check_call '^curl http://127.0.0.1:18001/health/ready$'
  check_no_call '^curl http://127.0.0.1:1800[23]/health'
}
case_web_returns_html() { new_project_with_artifacts; FAKE_WEB_TYPE=text/html run_script; check_not_ready; }
case_web_direct_returns_html() { new_project_with_artifacts; FAKE_DIRECT_TYPE=text/html run_script; check_not_ready; }
case_ready_after_retry() {
  new_project_with_artifacts
  FAKE_API_FAILS_ONCE=1 READY_TIMEOUT=10 run_script
  check_succeeded
  check_call '^npm'
}

# 上限值在建立任何資源前檢查：非數字進到算術展開，會在服務啟動後才以看不懂的訊息中止（字串甚至會被當成運算式執行）。
run_with_invalid_timeout() { # <值>
  new_project_with_artifacts
  READY_TIMEOUT="$1" run_script
  check_nothing_created
  check_artifacts_kept
  check_output "REAL_BACKEND_READY_TIMEOUT_SECONDS 必須是正整數"
}
case_ready_timeout_not_a_number() { run_with_invalid_timeout abc; }
case_ready_timeout_is_zero() { run_with_invalid_timeout 0; }

case_unpause_fails() {
  new_project_with_artifacts
  FAKE_FAIL=unpause run_script
  check_succeeded
  check_cleaned
}

check_cleanup_failed() {
  check_failed
  check_cleanup_instructions
  [ -d "$case_dir/state/lock" ]
  report "保留鎖" $?
}
case_down_fails() {
  new_project_with_artifacts
  FAKE_FAIL=down run_script
  check_cleanup_failed
  check_output "清除測試環境失敗"
  check_no_call '^docker container rm'
}
case_artifacts_cannot_be_deleted() {
  new_project_with_artifacts
  FAKE_FAIL=rm run_script
  check_cleanup_failed
  check_output "刪除測試產物目錄失敗"
  check_call ' down -v '
  check_no_call '^docker container rm'
}
case_lock_cannot_be_removed() {
  new_project_with_artifacts
  FAKE_FAIL=lock_rm run_script
  check_cleanup_failed
  check_output "無法移除執行鎖"
}

run_without_secrets() { # <假 od 目錄>
  new_project_with_artifacts
  EXTRA_PATH="$tmp_root/$1" run_script
  check_failed
  check_output "無法產生隨機機密"
  check_no_call 'compose .* build'
  [ ! -d "$case_dir/state/lock" ]
  report "沒有留下鎖" $?
}
case_secret_is_empty() { run_without_secrets od_empty; }
case_secret_source_fails() { run_without_secrets od_fails; }

readonly SECRET_NAMES="POSTGRES_PASSWORD JWT_SIGNING_KEY TICKET_SIGNING_KEY ADMIN_PASSWORD"
secret_value() { sed -n "s/^REAL_BACKEND_$2=//p" "$1" 2>/dev/null; }

check_secrets_not_in_output() {
  local name value is_clean=0
  for name in $SECRET_NAMES; do
    value="$(secret_value "$case_dir/state/env" "$name")"
    { [ -n "$value" ] && ! grep -qF -- "$value" "$output"; } || is_clean=1
  done
  report "有產生機密且輸出不含任何一個" $is_clean
}
case_secrets() {
  new_project
  run_script
  check_secrets_not_in_output
  cp "$case_dir/state/env" "$case_dir/first_env" 2>/dev/null
  local password
  password="$(secret_value "$case_dir/state/env" ADMIN_PASSWORD)"
  [ "${#password}" -ge 8 ] && [[ "$password" =~ [A-Za-z] ]] && [[ "$password" =~ [0-9] ]]
  report "管理員密碼符合產品的密碼強度規則" $?
  grep -qxF 'REAL_BACKEND_WEB_URL=http://127.0.0.1:18002' "$case_dir/state/env_test" &&
    grep -qxF 'REAL_BACKEND_WEB_DIRECT_URL=http://127.0.0.1:18003' "$case_dir/state/env_test"
  report "站台位址以環境變數傳給測試" $?
  run_script
  check_secrets_not_in_output
  local name is_different=0
  for name in $SECRET_NAMES; do
    [ "$(secret_value "$case_dir/first_env" "$name")" != "$(secret_value "$case_dir/state/env" "$name")" ] || is_different=1
  done
  report "兩次執行的機密不同" $is_different
}
case_secrets_after_failure() {
  new_project
  FAKE_FAIL=test run_script
  check_secrets_not_in_output
}

# 模擬終端機的 Ctrl+C：訊號送給受測腳本的整個 process group。
start_blocked_at() { # <步驟>
  set -m
  FAKE_BLOCK="$1" start_script &
  script_pid=$!
  set +m
  wait_for_file "$case_dir/state/blocked"
  report "停在 $1" $?
}
wait_for_script() {
  for _ in $(seq 1 200); do kill -0 "$script_pid" 2>/dev/null || break; sleep 0.1; done
  kill -KILL -- "-$script_pid" 2>/dev/null
  wait "$script_pid" 2>/dev/null
  status=$?
}
run_interrupted() { # <訊號> <步驟>
  new_project_with_artifacts
  start_blocked_at "$2"
  kill "-$1" -- "-$script_pid"
  wait_for_script
  check_failed
  check_output "已中斷"
  check_cleaned
}
case_interrupted_by_int() { run_interrupted INT test; check_output "已中斷（步驟：執行測試）"; }
case_interrupted_by_term() { run_interrupted TERM test; }
case_interrupted_while_building() { run_interrupted INT build; check_no_call '^npm'; }
case_interrupted_before_ownership() {
  new_project_with_artifacts
  start_blocked_at ls_container
  kill -INT -- "-$script_pid"
  wait_for_script
  check_failed
  [ ! -d "$case_dir/state/lock" ]
  report "鎖已移除" $?
  check_environment_untouched
  check_no_call 'compose .* down'
  check_artifacts_kept
}
case_interrupted_during_cleanup() {
  new_project_with_artifacts
  start_blocked_at down
  kill -INT -- "-$script_pid"
  kill -TERM -- "-$script_pid"
  sleep 0.3
  : > "$case_dir/state/release"
  wait_for_script
  check_call '^completed down$'
  check_cleaned
}

case_cleanup_retries_interrupted_down() {
  new_project_with_artifacts
  FAKE_DOWN_INTERRUPTED_ONCE=1 run_script
  check_cleaned
}

# ---- 執行 ----
mapfile -t cases < <(declare -F | awk '{print $3}' | grep '^case_')
for index in "${!cases[@]}"; do
  while [ "$(jobs -rp | wc -l)" -ge "$MAX_PARALLEL_CASES" ]; do wait -n; done
  (
    case_name="${cases[$index]#case_}"
    case_dir="$tmp_root/$case_name"
    "${cases[$index]}"
  ) > "$tmp_root/result.$index" 2>&1 &
done
wait
for index in "${!cases[@]}"; do cat "$tmp_root/result.$index"; done

failures="$(cat "$tmp_root"/result.* | grep -c '^FAIL: ')"
# 沒有任何斷言結果代表案例根本沒跑到，不可當成通過。
for index in "${!cases[@]}"; do
  grep -qE '^(PASS|FAIL): ' "$tmp_root/result.$index" || { echo "FAIL: ${cases[$index]} 沒有任何斷言結果"; failures=$((failures + 1)); }
done
echo "PASS $(cat "$tmp_root"/result.* | grep -c '^PASS: ') 項"
if [ "$failures" -ne 0 ]; then
  # verify-test-evidence.sh 以單獨一行的失敗數判定測試失敗。
  echo "  $failures failed"
  exit 1
fi
