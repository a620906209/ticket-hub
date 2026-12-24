<script setup lang="ts">
import { useHoldCountdown } from '../composables/useHoldCountdown'

const props = defineProps<{ heldUntilUtc: string }>()
const { remainingText, isExpired } = useHoldCountdown(() => props.heldUntilUtc)
</script>

<template>
  <span v-if="isExpired" class="hold-countdown">付款期限已到</span>
  <span v-else-if="remainingText" role="timer" class="hold-countdown">剩餘 {{ remainingText }}</span>
</template>

<style scoped>
/* 等寬數字：每秒更新時文字寬度不跳動 */
.hold-countdown {
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
</style>
