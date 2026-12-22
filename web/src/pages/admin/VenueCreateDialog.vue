<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { createSeatMap, createVenue } from '../../api/admin'
import type { SeatRow } from '../../utils/seatMapDraft'
import { isUnknownResult, toErrorMessage } from '../../utils/errors'
import SeatMapEditor from './SeatMapEditor.vue'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{
  'update:modelValue': [value: boolean]
  /** 場館已建立、座位圖尚在處理：不論座位圖結果，列表都要刷新 */
  'venue-created': []
  completed: [venueId: string]
  /** 有結果不明的請求且對話框關閉：由頁面重新查詢供使用者確認 */
  'needs-refresh': []
}>()

const step = ref<1 | 2>(1)
const name = ref('')
const nameError = ref('')
// 有值代表場館已建立，之後的送出只重試座位圖，避免重複建立場館
const createdVenueId = ref('')
const isSubmitting = ref(false)
const errorMessage = ref('')
const hasUnknownResult = ref(false)
const isSeatMapResultUnknown = ref(false)
// 每次開啟換一個 key，讓座位編輯區回到初始狀態
const editorKey = ref(0)
const editor = ref<InstanceType<typeof SeatMapEditor>>()

const primaryLabel = computed(() => (createdVenueId.value ? '重試建立座位圖' : '建立'))

watch(
  () => props.modelValue,
  (isOpen) => {
    if (!isOpen) {
      if (hasUnknownResult.value) emit('needs-refresh')
      hasUnknownResult.value = false
      return
    }
    step.value = 1
    name.value = ''
    nameError.value = ''
    createdVenueId.value = ''
    errorMessage.value = ''
    hasUnknownResult.value = false
    isSeatMapResultUnknown.value = false
    editorKey.value++
  },
)

function goToSeatStep(): void {
  if (!name.value.trim()) {
    nameError.value = '請輸入場館名稱'
  } else if (name.value.length > 200) {
    nameError.value = '場館名稱長度不可超過 200 字'
  } else {
    nameError.value = ''
    step.value = 2
  }
}

function goBack(): void {
  if (!hasUnknownResult.value) errorMessage.value = ''
  step.value = 1
}

async function createVenueOnce(): Promise<boolean> {
  if (createdVenueId.value) return true
  try {
    createdVenueId.value = (await createVenue(name.value)).id
    return true
  } catch (error) {
    if (isUnknownResult(error)) {
      hasUnknownResult.value = true
      errorMessage.value = '未收到建立結果，場館可能已建立，請先關閉對話框並重新整理列表確認，再決定是否重試'
    } else {
      errorMessage.value = toErrorMessage(error, '建立場館失敗')
    }
    return false
  }
}

async function createSeats(seats: SeatRow[]): Promise<boolean> {
  try {
    await createSeatMap(createdVenueId.value, seats)
    return true
  } catch (error) {
    if (isUnknownResult(error)) {
      hasUnknownResult.value = true
      isSeatMapResultUnknown.value = true
      errorMessage.value = '未收到建立結果，座位圖可能已建立，請先關閉對話框確認該場館的座位數再決定是否重試'
    } else {
      errorMessage.value = toErrorMessage(error, '建立座位圖失敗')
    }
    return false
  }
}

// seats 為 null 代表略過座位圖
async function create(seats: SeatRow[] | null): Promise<void> {
  isSubmitting.value = true
  errorMessage.value = ''
  try {
    const isNewVenue = !createdVenueId.value
    if (!(await createVenueOnce())) return
    if (seats) {
      if (isNewVenue) emit('venue-created')
      if (!(await createSeats(seats))) return
    }
    ElMessage.success(seats ? `場館與座位圖建立成功，共 ${seats.length.toLocaleString('en-US')} 個座位` : '場館建立成功')
    hasUnknownResult.value = false
    emit('completed', createdVenueId.value)
    emit('update:modelValue', false)
  } finally {
    isSubmitting.value = false
  }
}

async function handleSubmit(): Promise<void> {
  if (isSubmitting.value) return
  // 結果不明的提醒在下一次請求送出前仍然成立，不隨前端檢查清除
  if (!hasUnknownResult.value) errorMessage.value = ''
  // 座位內容未通過檢查時兩支 API 都不呼叫
  const seats = editor.value?.takeSeats()
  if (seats) await create(seats)
}

async function handleSkip(): Promise<void> {
  if (isSubmitting.value) return
  if (editor.value?.hasContent()) {
    const isConfirmed = await ElMessageBox.confirm('已輸入的座位內容將被捨棄，只建立場館。', '略過座位圖？', {
      confirmButtonText: '只建立場館',
      cancelButtonText: '返回',
      type: 'warning',
    }).then(
      () => true,
      () => false,
    )
    // 確認框可能被重複開啟，等待期間另一次確認可能已開始或完成建立
    if (!isConfirmed || isSubmitting.value || createdVenueId.value) return
  }
  await create(null)
}

function handleBeforeClose(done: () => void): void {
  if (!isSubmitting.value) done()
}
</script>

<template>
  <el-dialog
    :model-value="modelValue"
    title="建立場館"
    width="min(640px, calc(100% - 32px))"
    :close-on-click-modal="false"
    :before-close="handleBeforeClose"
    @update:model-value="emit('update:modelValue', $event)"
  >
    <ol class="steps">
      <li :aria-current="step === 1 ? 'step' : undefined">1. 場館名稱</li>
      <li :aria-current="step === 2 ? 'step' : undefined">2. 座位圖</li>
    </ol>

    <el-alert
      v-if="createdVenueId && !isSubmitting"
      :title="`場館「${name}」已建立${isSeatMapResultUnknown ? '' : '，座位圖尚未建立'}`"
      type="warning"
      show-icon
      :closable="false"
      class="notice"
    />
    <el-alert v-if="errorMessage" :title="errorMessage" type="error" show-icon :closable="false" class="notice" />

    <el-form v-show="step === 1" label-position="top" class="venue-name-step" @submit.prevent="goToSeatStep">
      <el-form-item label="場館名稱" :error="nameError">
        <!-- 不設 maxlength：超長名稱須顯示原因，不可默默截斷 -->
        <el-input v-model="name" />
      </el-form-item>
      <div class="actions">
        <el-button type="primary" native-type="submit">下一步</el-button>
      </div>
    </el-form>

    <div v-show="step === 2">
      <SeatMapEditor :key="editorKey" ref="editor" />
      <div class="actions">
        <template v-if="!createdVenueId">
          <el-button :disabled="isSubmitting" @click="goBack">上一步</el-button>
          <el-button :disabled="isSubmitting" @click="handleSkip">略過座位圖</el-button>
        </template>
        <el-button type="primary" :loading="isSubmitting" @click="handleSubmit">{{ primaryLabel }}</el-button>
      </div>
    </div>
  </el-dialog>
</template>

<style scoped>
.steps {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 24px;
  margin: 0 0 16px;
  padding: 0;
  list-style: none;
  color: var(--color-text-secondary);
}
.steps [aria-current='step'] {
  color: var(--el-text-color-primary);
  font-weight: 700;
}
.notice {
  margin-bottom: 16px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 16px;
}
.actions .el-button + .el-button {
  margin-left: 0;
}
</style>
