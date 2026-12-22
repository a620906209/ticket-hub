<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  eventName: string
  availableSeatCount: number
  heldSeatCount: number
  soldSeatCount: number
}>()

const total = computed(() => props.availableSeatCount + props.heldSeatCount + props.soldSeatCount)
const soldRatio = computed(() => (total.value === 0 ? 0 : (props.soldSeatCount * 100) / total.value))
// 無條件捨去：還有座位未售時不可顯示 100%
const soldPercent = computed(() => Math.floor(soldRatio.value))
// 級距用未捨去的比例判定
const barColor = computed(() => {
  if (soldRatio.value >= 90) return 'var(--el-color-success)'
  return soldRatio.value >= 50 ? 'var(--el-color-primary)' : 'var(--el-color-info)'
})
</script>

<template>
  <div class="seat-sales-progress">
    <div v-if="total === 0" class="seat-sales-empty">尚無座位資料</div>
    <template v-else>
      <el-progress
        :percentage="soldPercent"
        :color="barColor"
        :show-text="false"
        :aria-label="`${eventName} 座位銷售進度`"
      />
      <div>座位 已售 {{ soldSeatCount }} / {{ total }}（{{ soldPercent }}%）</div>
      <div v-if="heldSeatCount > 0" class="seat-sales-held">保留中 {{ heldSeatCount }}</div>
    </template>
  </div>
</template>

<style scoped>
.seat-sales-progress {
  font-size: 14px;
}

/* 列表一次有多條進度條，載入時的寬度動畫只是干擾 */
.seat-sales-progress :deep(.el-progress-bar__inner) {
  transition: none;
}

.seat-sales-empty,
.seat-sales-held {
  color: var(--color-text-secondary);
}
</style>
