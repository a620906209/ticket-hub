#!/usr/bin/env bash
# 在 git worktree 內以獨立的 compose 專案跑測試，避免 `docker compose exec` 測到主目錄的程式碼。
# 用法（在 worktree 內執行）：
#   bash scripts/worktree-test.sh api test tests/ProjectC.Architecture.Tests   # 等同容器內 dotnet test ...
#   bash scripts/worktree-test.sh api ef migrations has-pending-model-changes --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi   # 須先跑過一次 api test（還原套件）
#   bash scripts/worktree-test.sh api ef migrations add <名稱> --project src/ProjectC.Infrastructure --startup-project src/ProjectC.WebApi   # 產生 migration 檔，不連資料庫；同樣須先跑過一次 api test
#   bash scripts/worktree-test.sh web run lint                                # 等同容器內 npm run lint
#   bash scripts/worktree-test.sh clean                                       # 刪除本 worktree 的 build volume 與映像
# 只跑一次性容器，不啟動 db／redis，也不對外開 port：服務名稱會與主環境共用同一個 docker 網路，
# 同時啟動兩組 db 可能連到開發資料庫。整合測試由 Testcontainers 自行建立資料庫。
# NuGet 與 node_modules 共用主環境的 volume；有改套件的 change 不可用 web，須另行處理。
set -euo pipefail

cd "$(git rev-parse --show-toplevel)"

main_directory="$(cd "$(git rev-parse --git-common-dir)/.." && pwd)"
if [ "$main_directory" = "$(pwd)" ]; then
  echo "這裡是主目錄，請直接用 docker compose exec" >&2
  exit 2
fi
[ -f "$main_directory/.env" ] || { echo "找不到主目錄的 .env" >&2; exit 2; }

project="projectc-wt-$(basename "$(pwd)" | tr '[:upper:]' '[:lower:]' | tr -c 'a-z0-9\n' '-')"
compose=(docker compose -p "$project" --env-file "$main_directory/.env" -f docker-compose.yml)

export MSYS_NO_PATHCONV=1
# Windows 版 docker 看不懂 /c/...，須先轉成 C:/...
command -v cygpath >/dev/null && compose[5]="$(cygpath -m "$main_directory/.env")"

# 映像的 ENTRYPOINT 會啟動 API／Vite，必須覆寫；連線字串改成無效主機，即使誤啟動 API 也連不到開發資料庫。
run=(run --rm --no-deps -T
  -e ConnectionStrings__DefaultConnection="Host=disabled.invalid;Database=none;Username=none"
  -e ConnectionStrings__Redis=disabled.invalid:6379,abortConnect=false)

target="${1:-}"
[ "$#" -eq 0 ] || shift
case "$target" in
  api) case "${1:-} ${2:-} ${3:-}" in
         "test "*|"ef migrations has-pending-model-changes"|"ef migrations add") ;;
         *) echo "api 只接受 test、ef migrations has-pending-model-changes 與 ef migrations add" >&2; exit 2 ;;
       esac
       "${compose[@]}" "${run[@]}" --entrypoint dotnet -v projectc_nuget_packages:/root/.nuget/packages api "$@" ;;
  web) [ "${1:-}" = run ] || { echo "web 只接受 run" >&2; exit 2; }
       "${compose[@]}" "${run[@]}" --entrypoint npm -v projectc_web_node_modules:/app/node_modules web "$@" ;;
  clean) docker volume ls -q --filter "label=com.docker.compose.project=$project" | xargs -r docker volume rm
         docker image rm "$project-api" "$project-web" 2>/dev/null || true ;;
  *) echo "用法：bash scripts/worktree-test.sh api test ...｜web run ...｜clean" >&2; exit 2 ;;
esac
