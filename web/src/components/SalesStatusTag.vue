<script setup lang="ts">
import type { SalesStatus } from '../utils/salesWindow'

// 只有後台需要讓已停售與尚未開賣分出深淺，買家端不傳即維持原外觀
defineProps<{ status: SalesStatus; isClosedDark?: boolean }>()

// 狀態以文字表達，顏色只是輔助（event-sales-window-web-ui design.md 決策 5）。
const SALES_STATUS_DISPLAY: Record<SalesStatus, { label: string; tagType: 'success' | 'info' }> = {
  NotOpen: { label: '尚未開賣', tagType: 'info' },
  Open: { label: '販售中', tagType: 'success' },
  Closed: { label: '已停售', tagType: 'info' },
}
</script>

<template>
  <el-tag
    :type="SALES_STATUS_DISPLAY[status].tagType"
    :effect="isClosedDark && status === 'Closed' ? 'dark' : 'light'"
    disable-transitions
  >{{ SALES_STATUS_DISPLAY[status].label }}</el-tag>
</template>
