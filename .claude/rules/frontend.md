---
paths:
  - "**/web/**"
---

# 前端規範

## 命名

- 元件檔名與元件名用 `PascalCase`（例如 `UserProfileCard.vue`）
- composable 以 `use` 開頭（例如 `useUserProfile`）
- props／emit 事件用 `camelCase`（template 中事件監聽用 `kebab-case`）

## 結構

- 一律使用 Composition API + `<script setup>`
- API 呼叫集中於獨立的 service／api 層，元件不直接寫 fetch 細節；一律透過統一攔截器帶入 Auth Header
- 狀態管理用 Pinia；跨頁共享才進 store，元件區域狀態留在元件內
- 使用者輸入的渲染限制見 `CLAUDE.md`「禁止行為」

## UI Skill 路由

涉及 UI、UX、版面、樣式、元件或動畫時，先用 `ui-router` skill 選**一個**主要 UI skill。除非使用者明確要求，不要同時套用互相衝突的視覺風格 skill；必要時再以 `emil-design-eng` 審查互動細節。

## 驗證

- 送審前的 lint 與 build 指令見 `review-loop` skill「送審前靜態檢查」
- 有前端變更的 change 在審查通過並 commit 後，必須做真實瀏覽器驗證，見 `review-loop` skill「前端真實瀏覽器驗證」
