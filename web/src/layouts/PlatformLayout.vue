<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '../stores/auth'
import AreaSwitcher from '../components/AreaSwitcher.vue'

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()

const menuItems = [
  { index: '/platform/organizers', label: '主辦方審核' },
  { index: '/platform/posters', label: '海報管理' },
  { index: '/platform/seat-maps', label: '座位圖管理' },
]

// 子頁（如座位圖編輯頁）沒有自己的選單項目，歸到所屬項目
const activeIndex = computed(
  () => menuItems.find(({ index }) => route.path === index || route.path.startsWith(`${index}/`))?.index ?? route.path,
)

async function handleLogout(): Promise<void> {
  await authStore.logout()
  await router.push('/login')
}
</script>

<!-- 只有三個選單項目，窄螢幕以換列處理，不比照 AdminLayout 做抽屜（event-poster-takedown） -->
<template>
  <div class="platform-layout">
    <div class="platform-nav">
      <el-menu mode="horizontal" router :ellipsis="false" class="platform-nav-menu" :default-active="activeIndex">
        <el-menu-item
          v-for="item in menuItems"
          :key="item.index"
          :index="item.index"
          :aria-current="item.index === activeIndex ? 'page' : undefined"
        >{{ item.label }}</el-menu-item>
      </el-menu>
      <el-button text class="platform-nav-logout" @click="handleLogout">登出</el-button>
      <AreaSwitcher current="platform" class="platform-nav-area-switcher" />
    </div>
    <div class="platform-content">
      <router-view />
    </div>
  </div>
</template>

<style scoped>
/* 區域底色與導覽列色條（web-area-separation 決策 3），與主辦方後台同一套結構、不同顏色 */
.platform-layout {
  min-height: 100svh;
  background: var(--color-bg-platform);
}
.platform-nav {
  display: flex;
  align-items: center;
  background: var(--color-bg-elevated);
  border-top: 4px solid var(--color-area-platform);
  border-bottom: 1px solid var(--el-menu-border-color);
  padding: 0 16px;
}
.platform-nav-area-switcher {
  flex-shrink: 0;
  margin-left: 8px;
}
.platform-nav-menu {
  flex-grow: 1;
  min-width: 0;
  border-bottom: none;
}
.platform-nav-logout {
  flex-shrink: 0;
}
/* 目前頁不只靠顏色：底線加粗體（AWU-PLATFORM-NAV-002） */
.platform-nav-menu .el-menu-item[aria-current='page'] {
  border-bottom: 2px solid var(--el-menu-active-color);
  font-weight: 700;
}
.platform-content {
  max-width: 1080px;
  margin: 24px auto;
  padding: 0 16px;
}

@media (max-width: 720px) {
  /* 選單自成上方一列，登出與切換鈕在下一列靠右；元素順序不變 */
  .platform-nav {
    flex-wrap: wrap;
    padding-left: 8px;
  }
  .platform-nav-menu {
    flex-basis: 100%;
  }
  /* 320px 寬要排得下三個項目 */
  .platform-nav-menu .el-menu-item {
    padding: 0 10px;
  }
  .platform-nav-logout {
    margin-left: auto;
  }
}
</style>
