#!/usr/bin/env bash
# web/playwright.real-backend.config.ts 的自我測試：直接執行 Playwright，不啟動任何站台與瀏覽器。
# 用法：bash scripts/tests/real-backend-playwright-config.test.sh
set -uo pipefail

web_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../web" && pwd)"
cd "$web_dir" || exit 1
mkdir -p node_modules/.tmp
work_dir="$(mktemp -d node_modules/.tmp/real-backend-config-test.XXXXXX)" || exit 1
trap 'rm -rf "$web_dir/$work_dir"' EXIT

valid_url='http://127.0.0.1:1'
run_command='scripts/run-real-backend-tests.sh'
sentinel='SENTINEL-EXECUTED'

# 暫存設定沿用正式設定，只換測試目錄；測試不使用 page，因此不需要站台與瀏覽器。
make_case() {
  local directory="$work_dir/$1" projects="$2"
  mkdir -p "$directory/tests"
  cat > "$directory/playwright.config.mjs" <<CONFIG
import base from '../../../../playwright.real-backend.config.ts'
export default { ...base, testDir: './tests', outputDir: './results', ${projects} }
CONFIG
}
probe_projects="projects: [{ name: 'probe', testMatch: '**/*.spec.js' }]"

add_spec() {
  printf "import { test } from '@playwright/test'\n%s\n" "$2" > "$work_dir/$1/tests/probe.spec.js"
}

passing_test="test('會執行', () => { console.log('$sentinel') })"

for name in no-address localhost-web localhost-direct external-web external-direct control; do
  make_case "$name" "$probe_projects"
  add_spec "$name" "$passing_test"
done
make_case skipped "$probe_projects"
add_spec skipped "$passing_test
test.skip('被略過', () => {})"
make_case all-skipped "$probe_projects"
add_spec all-skipped "test.skip('被略過', () => {})"
make_case no-tests "$probe_projects"
# 保留正式設定的組別：指定的組別沒有任何測試，且呼叫端放行空集合時，仍須失敗
make_case empty-group ''

# run_case <名稱> <web 位址> <web-direct 位址> [Playwright 參數...]
run_case() {
  local name="$1" web_url="$2" direct_url="$3"
  shift 3
  env -u REAL_BACKEND_WEB_URL -u REAL_BACKEND_WEB_DIRECT_URL \
    ${web_url:+REAL_BACKEND_WEB_URL="$web_url"} ${direct_url:+REAL_BACKEND_WEB_DIRECT_URL="$direct_url"} \
    npx --no-install playwright test --config "$work_dir/$name/playwright.config.mjs" "$@" > "$work_dir/$name/output" 2>&1
  echo "$?" > "$work_dir/$name/exit"
}

run_case no-address '' '' &
run_case localhost-web 'http://localhost:18080' "$valid_url" &
run_case localhost-direct "$valid_url" 'http://localhost:18080' &
run_case external-web 'http://example.test' "$valid_url" &
run_case external-direct "$valid_url" 'http://example.test' &
run_case control "$valid_url" "$valid_url" &
run_case skipped "$valid_url" "$valid_url" &
run_case all-skipped "$valid_url" "$valid_url" &
run_case no-tests "$valid_url" "$valid_url" &
run_case empty-group "$valid_url" "$valid_url" --project=timeout --pass-with-no-tests &
wait

failures=0
# check <名稱> <說明> <判定指令...>
check() {
  local name="$1" description="$2"
  shift 2
  if "$@"; then
    echo "PASS: $name：$description"
  else
    echo "FAIL: $name：$description（結束碼 $(cat "$work_dir/$name/exit")）"
    sed 's/^/    /' "$work_dir/$name/output"
    failures=$((failures + 1))
  fi
}
exits_zero() { [ "$(cat "$work_dir/$1/exit")" = 0 ]; }
exits_nonzero() { [ "$(cat "$work_dir/$1/exit")" != 0 ]; }
output_has() { grep -qF -- "$2" "$work_dir/$1/output"; }
output_lacks() { ! output_has "$1" "$2"; }

for name in no-address localhost-web localhost-direct external-web external-direct; do
  check "$name" '結束碼非 0' exits_nonzero "$name"
  check "$name" "指出執行指令 $run_command" output_has "$name" "$run_command"
  check "$name" '沒有任何測試開始執行' output_lacks "$name" "$sentinel"
done
check control '合法位址且測試通過時結束碼 0' exits_zero control
check control '測試有執行' output_has control "$sentinel"
check skipped '有測試被略過時結束碼非 0' exits_nonzero skipped
check skipped '指出有測試被略過' output_has skipped '有測試被略過'
check all-skipped '全部被略過時結束碼非 0' exits_nonzero all-skipped
check all-skipped '指出沒有任何測試被執行' output_has all-skipped '沒有任何測試被執行'
check no-tests '沒有任何測試時結束碼非 0' exits_nonzero no-tests
check empty-group '組別沒有測試且放行空集合時結束碼非 0' exits_nonzero empty-group
check empty-group '指出沒有任何測試被執行' output_has empty-group '沒有任何測試被執行'

if [ "$failures" -gt 0 ]; then
  echo "  $failures failed"
  exit 1
fi
echo '全部通過'
