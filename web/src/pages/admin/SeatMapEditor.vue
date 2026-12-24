<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import {
  addBatch,
  countSeats,
  expandSeats,
  formatBatchPreview,
  formatRowRange,
  validateDraft,
  type BatchDraft,
  type SeatBatch,
  type SeatRow,
} from '../../utils/seatMapDraft'

const batchDraft = reactive<BatchDraft>({ zoneCode: '', start: 1, end: 100, seatsPerRow: undefined })
const batches = ref<SeatBatch[]>([])
const rows = ref<SeatRow[]>([])
const isManualOpen = ref(false)
const batchError = ref('')
const submitError = ref('')
const incompleteRowIndexes = ref<number[]>([])

const preview = computed(() => formatBatchPreview(batchDraft, batches.value))
const totalSeats = computed(() => countSeats(batches.value, rows.value).toLocaleString('en-US'))

function handleAddBatch(): void {
  const result = addBatch(batchDraft, batches.value, rows.value)
  batchError.value = result.error
  if (!result.batch) return
  batches.value.push(result.batch)
  batchDraft.zoneCode = ''
}

function addRow(): void {
  rows.value.push({ zoneCode: '', seatNumber: '', rowLabel: '' })
}

function toggleManual(): void {
  isManualOpen.value = !isManualOpen.value
  if (isManualOpen.value && rows.value.length === 0) addRow()
}

function removeRow(index: number): void {
  rows.value.splice(index, 1)
  // 索引已位移，保留舊標示會指到別列
  incompleteRowIndexes.value = []
}

// 通過檢查才回傳展開後的座位；失敗時原因顯示在編輯區，呼叫端不得送出任何請求
function takeSeats(): SeatRow[] | null {
  const result = validateDraft(batchDraft.zoneCode, batches.value, rows.value)
  submitError.value = result.error
  incompleteRowIndexes.value = result.incompleteRowIndexes
  if (incompleteRowIndexes.value.length > 0) isManualOpen.value = true
  return result.error ? null : expandSeats(batches.value, rows.value)
}

function hasContent(): boolean {
  const hasRowContent = rows.value.some((row) => row.zoneCode.trim() || row.seatNumber.trim() || row.rowLabel?.trim())
  return batches.value.length > 0 || hasRowContent || !!batchDraft.zoneCode.trim()
}

defineExpose({ takeSeats, hasContent })
</script>

<template>
  <div class="seat-map-editor">
    <el-alert v-if="submitError" :title="submitError" type="error" show-icon :closable="false" class="notice" />

    <el-form label-position="top" @submit.prevent="handleAddBatch">
      <div class="batch-fields">
        <el-form-item label="分區代碼">
          <!-- 不設 maxlength：超長代碼須顯示原因，不可默默截斷 -->
          <el-input v-model="batchDraft.zoneCode" />
        </el-form-item>
        <el-form-item label="起始號碼">
          <el-input-number v-model="batchDraft.start" :min="1" :step="1" :precision="0" controls-position="right" />
        </el-form-item>
        <el-form-item label="結束號碼">
          <el-input-number v-model="batchDraft.end" :min="1" :step="1" :precision="0" controls-position="right" />
        </el-form-item>
        <el-form-item label="每排座位數（選填）">
          <el-input-number v-model="batchDraft.seatsPerRow" :min="1" :step="1" :precision="0" controls-position="right" />
        </el-form-item>
      </div>
      <p v-if="preview" class="preview">{{ preview }}</p>
      <el-alert v-if="batchError" :title="batchError" type="error" show-icon :closable="false" class="notice" />
      <el-button native-type="submit">加入</el-button>
    </el-form>

    <el-table v-if="batches.length > 0" :data="batches" class="batch-table">
      <el-table-column prop="zoneCode" label="分區" min-width="80" />
      <el-table-column label="號碼範圍" min-width="110">
        <template #default="{ row }">{{ row.start }}~{{ row.end }}</template>
      </el-table-column>
      <el-table-column label="席數" min-width="70">
        <template #default="{ row }">{{ (row.end - row.start + 1).toLocaleString('en-US') }}</template>
      </el-table-column>
      <el-table-column label="排" min-width="70">
        <template #default="{ row }">{{ formatRowRange(row) || '—' }}</template>
      </el-table-column>
      <el-table-column label="操作" width="80">
        <template #default="{ $index }">
          <el-button link type="danger" @click="batches.splice($index, 1)">刪除</el-button>
        </template>
      </el-table-column>
    </el-table>
    <p class="seat-total">總席數：{{ totalSeats }}</p>

    <el-button link type="primary" :aria-expanded="isManualOpen" @click="toggleManual">手動新增</el-button>
    <div v-if="isManualOpen" class="manual-rows">
      <div v-for="(row, index) in rows" :key="index" class="seat-row">
        <el-input v-model="row.zoneCode" placeholder="分區代碼" aria-label="手動座位分區代碼" />
        <el-input v-model="row.seatNumber" placeholder="座位號碼" aria-label="手動座位號碼" />
        <el-input v-model="row.rowLabel" placeholder="排（選填）" aria-label="手動座位排（選填）" />
        <el-button link type="danger" @click="removeRow(index)">移除</el-button>
        <span v-if="incompleteRowIndexes.includes(index)" class="row-error">此列未填完整</span>
      </div>
      <el-button @click="addRow">新增一列</el-button>
    </div>
  </div>
</template>

<style scoped>
.notice {
  margin-bottom: 12px;
}
.batch-fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 0 12px;
}
.batch-fields :deep(.el-input-number) {
  width: 100%;
}
.preview {
  margin: 0 0 12px;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}
.batch-table {
  margin-top: 16px;
}
.seat-total {
  font-weight: 700;
}
.manual-rows {
  margin-top: 8px;
}
.seat-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.seat-row .el-input {
  flex: 1 1 100px;
  width: auto;
}
.row-error {
  flex-basis: 100%;
  color: var(--el-color-danger);
}
</style>
