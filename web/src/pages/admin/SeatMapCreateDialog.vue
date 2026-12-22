<script setup lang="ts">
import { ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { createSeatMap } from '../../api/admin'
import { isUnknownResult, toErrorMessage } from '../../utils/errors'
import SeatMapEditor from './SeatMapEditor.vue'

const props = defineProps<{ modelValue: boolean; venue: { id: string; name: string } | null }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  completed: [venueId: string]
  /** 有結果不明的請求且對話框關閉：由頁面重新查詢供使用者確認 */
  'needs-refresh': []
}>()

const isSubmitting = ref(false)
const errorMessage = ref('')
const hasUnknownResult = ref(false)
// 每次開啟換一個 key，讓座位編輯區回到初始狀態
const editorKey = ref(0)
const editor = ref<InstanceType<typeof SeatMapEditor>>()

watch(
  () => props.modelValue,
  (isOpen) => {
    if (!isOpen) {
      if (hasUnknownResult.value) emit('needs-refresh')
      hasUnknownResult.value = false
      return
    }
    errorMessage.value = ''
    hasUnknownResult.value = false
    editorKey.value++
  },
)

async function handleSubmit(): Promise<void> {
  if (isSubmitting.value || !props.venue) return
  const venueId = props.venue.id
  // 結果不明的提醒在下一次請求送出前仍然成立，不隨前端檢查清除
  if (!hasUnknownResult.value) errorMessage.value = ''
  const seats = editor.value?.takeSeats()
  if (!seats) return

  isSubmitting.value = true
  errorMessage.value = ''
  try {
    await createSeatMap(venueId, seats)
    ElMessage.success(`座位圖建立成功，共 ${seats.length.toLocaleString('en-US')} 個座位`)
    hasUnknownResult.value = false
    emit('completed', venueId)
    emit('update:modelValue', false)
  } catch (error) {
    if (isUnknownResult(error)) {
      hasUnknownResult.value = true
      errorMessage.value = '未收到建立結果，座位圖可能已建立，請先關閉對話框確認該場館的座位數再決定是否重試'
    } else {
      errorMessage.value = toErrorMessage(error, '建立座位圖失敗')
    }
  } finally {
    isSubmitting.value = false
  }
}

function handleBeforeClose(done: () => void): void {
  if (!isSubmitting.value) done()
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="新增座位圖"
    width="min(640px, calc(100% - 32px))"
    :close-on-click-modal="false"
    :before-close="handleBeforeClose"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <p class="venue-name">{{ venue?.name }}</p>
    <el-alert v-if="errorMessage" :title="errorMessage" type="error" show-icon :closable="false" class="notice" />
    <SeatMapEditor :key="editorKey" ref="editor" />
    <div class="actions">
      <el-button type="primary" :loading="isSubmitting" @click="handleSubmit">建立座位圖</el-button>
    </div>
  </el-dialog>
</template>

<style scoped>
.venue-name {
  margin: 0 0 16px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.notice {
  margin-bottom: 16px;
}
.actions {
  display: flex;
  justify-content: flex-end;
  margin-top: 16px;
}
</style>
