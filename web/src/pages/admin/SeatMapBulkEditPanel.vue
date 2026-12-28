<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import {
  addSeatBatch,
  applyRowLabels,
  findSeatKeysInRange,
  listZones,
  planRowAssignment,
  previewSeatBatch,
  removeSeats,
  renameZone,
  type RowPlanInput,
  type SeatMapDraft,
} from '../../utils/seatMapEdit'
import type { BatchDraft } from '../../utils/seatMapDraft'

const props = defineProps<{ draft: SeatMapDraft; isUsedByEvents: boolean; disabled: boolean }>()
const emit = defineEmits<{ change: [draft: SeatMapDraft] }>()

const zones = computed(() => listZones(props.draft).filter((zone) => zone.trim()))

const rowInput = reactive<RowPlanInput>({
  zoneCode: '',
  start: undefined,
  end: undefined,
  mode: 'fixed',
  rowLabel: '',
  seatsPerRow: undefined,
  firstRow: undefined,
})
const rowPlan = computed(() => planRowAssignment(props.draft, rowInput))
const hasRowCounts = computed(() => rowPlan.value.labels.size > 0 || rowPlan.value.skippedCount > 0)

function applyRows(): void {
  if (rowPlan.value.error) return
  emit('change', applyRowLabels(props.draft, rowPlan.value.labels))
}

const renameInput = reactive({ from: '', to: '' })
const renameError = ref('')

function applyRename(): void {
  const result = renameZone(props.draft, renameInput.from, renameInput.to)
  renameError.value = result.error
  if (result.error) return
  renameInput.from = ''
  renameInput.to = ''
  emit('change', result.draft)
}

const deleteInput = reactive<{ zoneCode: string; start: number | undefined; end: number | undefined }>({
  zoneCode: '',
  start: undefined,
  end: undefined,
})
const deleteKeys = computed(() => findSeatKeysInRange(props.draft, deleteInput.zoneCode, deleteInput.start, deleteInput.end))

function applyDelete(): void {
  if (deleteKeys.value.size === 0) return
  emit('change', removeSeats(props.draft, deleteKeys.value))
}

const batchInput = reactive<BatchDraft>({ zoneCode: '', start: 1, end: 100, seatsPerRow: undefined })
const batchError = ref('')
const batchPreview = computed(() => previewSeatBatch(props.draft, batchInput))

function applyBatch(): void {
  const result = addSeatBatch(props.draft, batchInput)
  batchError.value = result.error
  if (result.error) return
  batchInput.zoneCode = ''
  emit('change', result.draft)
}

// 草稿已變動時，先前的錯誤原因可能已不成立
watch(
  () => props.draft,
  () => {
    renameError.value = ''
    batchError.value = ''
  },
)
</script>

<template>
  <div class="bulk-edit-panel">
    <section class="rows-section" aria-labelledby="rows-heading">
      <h2 id="rows-heading">設定排</h2>
      <el-form label-position="top" :disabled="disabled" @submit.prevent="applyRows">
        <div class="fields">
          <el-form-item label="分區">
            <el-select v-model="rowInput.zoneCode" class="rows-zone" placeholder="請選擇分區">
              <el-option v-for="zone in zones" :key="zone" :label="zone" :value="zone" />
            </el-select>
          </el-form-item>
          <!-- 不設 min／precision：元件會默默改掉輸入值，不合法時應停用套用並說明原因 -->
          <el-form-item label="起始號碼">
            <el-input-number v-model="rowInput.start" class="rows-start" controls-position="right" />
          </el-form-item>
          <el-form-item label="結束號碼">
            <el-input-number v-model="rowInput.end" class="rows-end" controls-position="right" />
          </el-form-item>
        </div>
        <el-form-item label="設定方式">
          <el-radio-group v-model="rowInput.mode" class="rows-mode">
            <el-radio value="fixed">固定排名稱</el-radio>
            <el-radio value="perRow">依每排座位數</el-radio>
          </el-radio-group>
        </el-form-item>
        <div class="fields">
          <el-form-item v-if="rowInput.mode === 'fixed'" label="排名稱">
            <el-input v-model="rowInput.rowLabel" class="rows-label" />
          </el-form-item>
          <template v-else>
            <el-form-item label="每排座位數">
              <el-input-number
                v-model="rowInput.seatsPerRow"
                class="rows-per-row"
                :min="1"
                :step="1"
                :precision="0"
                controls-position="right"
              />
            </el-form-item>
            <el-form-item label="起始排號">
              <el-input-number v-model="rowInput.firstRow" class="rows-first-row" controls-position="right" />
            </el-form-item>
          </template>
        </div>
        <p v-if="hasRowCounts" class="hint">
          將設定 {{ rowPlan.labels.size }} 席，略過 {{ rowPlan.skippedCount }} 席<template v-if="rowPlan.changedCount > 0">，其中 {{ rowPlan.changedCount }} 席會改掉既有的排</template>
        </p>
        <p v-if="rowPlan.error" class="hint">{{ rowPlan.error }}</p>
        <el-button class="rows-apply" native-type="submit" :disabled="disabled || !!rowPlan.error">套用</el-button>
      </el-form>
    </section>

    <template v-if="!isUsedByEvents">
      <section class="rename-section" aria-labelledby="rename-heading">
        <h2 id="rename-heading">變更分區名稱</h2>
        <el-form label-position="top" :disabled="disabled" @submit.prevent="applyRename">
          <div class="fields">
            <el-form-item label="原分區">
              <el-select v-model="renameInput.from" class="rename-from" placeholder="請選擇分區">
                <el-option v-for="zone in zones" :key="zone" :label="zone" :value="zone" />
              </el-select>
            </el-form-item>
            <el-form-item label="新分區代碼">
              <el-input v-model="renameInput.to" class="rename-to" />
            </el-form-item>
          </div>
          <el-alert v-if="renameError" :title="renameError" type="error" show-icon :closable="false" class="notice" />
          <el-button class="rename-apply" native-type="submit" :disabled="disabled">變更名稱</el-button>
        </el-form>
      </section>

      <section class="delete-section" aria-labelledby="delete-heading">
        <h2 id="delete-heading">刪除號碼範圍</h2>
        <el-form label-position="top" :disabled="disabled" @submit.prevent="applyDelete">
          <div class="fields">
            <el-form-item label="分區">
              <el-select v-model="deleteInput.zoneCode" class="delete-zone" placeholder="請選擇分區">
                <el-option v-for="zone in zones" :key="zone" :label="zone" :value="zone" />
              </el-select>
            </el-form-item>
            <el-form-item label="起始號碼">
              <el-input-number v-model="deleteInput.start" class="delete-start" :min="1" :precision="0" controls-position="right" />
            </el-form-item>
            <el-form-item label="結束號碼">
              <el-input-number v-model="deleteInput.end" class="delete-end" :min="1" :precision="0" controls-position="right" />
            </el-form-item>
          </div>
          <p v-if="deleteKeys.size > 0" class="hint">將刪除 {{ deleteKeys.size.toLocaleString('en-US') }} 席</p>
          <el-button class="delete-apply" native-type="submit" type="danger" plain :disabled="disabled || deleteKeys.size === 0">
            刪除範圍
          </el-button>
        </el-form>
      </section>

      <section class="batch-section" aria-labelledby="batch-heading">
        <h2 id="batch-heading">批次新增</h2>
        <el-form label-position="top" :disabled="disabled" @submit.prevent="applyBatch">
          <div class="fields">
            <el-form-item label="分區代碼">
              <!-- 不設 maxlength：超長代碼須顯示原因，不可默默截斷 -->
              <el-input v-model="batchInput.zoneCode" class="batch-zone" />
            </el-form-item>
            <el-form-item label="起始號碼">
              <el-input-number v-model="batchInput.start" class="batch-start" :min="1" :step="1" :precision="0" controls-position="right" />
            </el-form-item>
            <el-form-item label="結束號碼">
              <el-input-number v-model="batchInput.end" class="batch-end" :min="1" :step="1" :precision="0" controls-position="right" />
            </el-form-item>
            <el-form-item label="每排座位數（選填）">
              <el-input-number
                v-model="batchInput.seatsPerRow"
                class="batch-per-row"
                :min="1"
                :step="1"
                :precision="0"
                controls-position="right"
              />
            </el-form-item>
          </div>
          <p v-if="batchPreview" class="hint batch-preview">{{ batchPreview }}</p>
          <el-alert v-if="batchError" :title="batchError" type="error" show-icon :closable="false" class="notice" />
          <el-button class="batch-add" native-type="submit" :disabled="disabled">加入</el-button>
        </el-form>
      </section>
    </template>
  </div>
</template>

<style scoped>
section {
  margin-bottom: 24px;
}
h2 {
  margin: 0 0 8px;
  font-size: 1.1rem;
}
.fields {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 0 12px;
  max-width: 720px;
}
.fields :deep(.el-input-number) {
  width: 100%;
}
.hint {
  margin: 0 0 12px;
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}
.notice {
  margin-bottom: 12px;
}
</style>
