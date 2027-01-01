<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import SeatMapBulkEditPanel from './SeatMapBulkEditPanel.vue'
import SeatMapSeatTable from './SeatMapSeatTable.vue'
import { updateSeatMapRows, getAdminSeatMap, replaceSeatMapSeats } from '../../api/seatMaps'
import { ApiError } from '../../api/httpClient'
import { useAuthStore } from '../../stores/auth'
import { useRetryFocus } from '../../composables/useRetryFocus'
import type { AdminSeatMapDetail } from '../../types/apiResponses'
import { isUnknownResult, toErrorMessage } from '../../utils/errors'
import { formatSeatMapLabel } from '../../utils/seatMapLabel'
import {
  createDraft,
  getSaveError,
  summarizeChanges,
  summarizeRowChanges,
  toChangedRows,
  toReplaceSeats,
  type SeatMapDraft,
} from '../../utils/seatMapEdit'

const UNUSED_RULE = '目前沒有活動使用這張座位圖，可以修改分區、座號、排，也可以增刪座位。'
const USED_RULE = '已有活動使用這張座位圖，只能設定排；已有訂單的排不能修改。需要改分區、座號或座位時，請另建新座位圖。'
const UNKNOWN_RESULT = '未收到儲存結果，變更可能已儲存。請重新載入確認；直接再存一次也不會重複套用。'

const route = useRoute()
const authStore = useAuthStore()

// 座位最多 50,000 席：草稿一律整份替換，不需要深層響應
const detail = shallowRef<AdminSeatMapDetail | null>(null)
const draft = shallowRef<SeatMapDraft | null>(null)
const loadGeneration = ref(0)
const isLoading = ref(false)
const isNotFound = ref(false)
const loadError = ref('')
const isSaving = ref(false)
const isConfirming = ref(false)
const isSaved = ref(false)
const saveError = ref('')
// 與 saveError 分開：檢查不過的訊息修正後就消失，伺服器回報的原因與「重新載入」須留著
const validationError = ref('')
const canReload = ref(false)
let latestLoadSequence = 0

const summary = computed(() => (draft.value ? summarizeChanges(draft.value) : { added: 0, modified: 0, removed: 0, total: 0 }))
const isDirty = computed(() => !isSaved.value && summary.value.total > 0)
const isBusy = computed(() => isSaving.value || isLoading.value)
const displayedSaveError = computed(() => validationError.value || saveError.value)

function clearSaveError(): void {
  validationError.value = ''
  saveError.value = ''
  canReload.value = false
}

async function load(shouldKeepDraftOnError = false): Promise<void> {
  const sequence = ++latestLoadSequence
  isLoading.value = true
  isNotFound.value = false
  loadError.value = ''
  try {
    const result = await getAdminSeatMap(String(route.params.seatMapId))
    if (sequence !== latestLoadSequence) return
    detail.value = result
    draft.value = createDraft(result.seats)
    loadGeneration.value += 1
    isSaved.value = false
    clearSaveError()
  } catch (error) {
    if (sequence !== latestLoadSequence) return
    const isMissing = error instanceof ApiError && error.status === 404
    if (shouldKeepDraftOnError && !isMissing) {
      validationError.value = ''
      saveError.value = toErrorMessage(error, '重新載入失敗')
      return
    }
    detail.value = null
    draft.value = null
    isNotFound.value = isMissing
    loadError.value = isMissing ? '' : toErrorMessage(error, '載入座位圖失敗')
  } finally {
    if (sequence === latestLoadSequence) isLoading.value = false
  }
}

function applyChange(next: SeatMapDraft): void {
  draft.value = next
  validationError.value = ''
  // 伺服器回報的衝突或結果不明仍須留著「重新載入」
  if (!canReload.value) saveError.value = ''
}

async function isAccepted(message: string, title: string, confirmButtonText: string, cancelButtonText = '取消'): Promise<boolean> {
  try {
    // autofocus 停用：儲存後可能無法復原，不讓連按 Enter 直接確認
    await ElMessageBox.confirm(message, title, { confirmButtonText, cancelButtonText, type: 'warning', autofocus: false })
    return true
  } catch {
    // 取消或關閉對話框時 ElMessageBox 以 reject 回報，不是錯誤
    return false
  }
}

function describeChanges(isUsedByEvents: boolean, current: SeatMapDraft): string {
  if (isUsedByEvents) {
    const { filled, changed, movedIntoLocked } = summarizeRowChanges(current)
    const [f, c, l] = [filled, changed, movedIntoLocked].map((count) => count.toLocaleString('en-US'))
    const lockedNote = movedIntoLocked > 0 ? `其中 ${l} 席改到已有訂單的排，儲存後就不能再改。` : ''
    return `將補上 ${f} 席的排、改掉 ${c} 席既有的排。某一排有訂單後就不能再改。${lockedNote}確定要儲存嗎？`
  }
  const { added, modified, removed } = summary.value
  const [a, m, r] = [added, modified, removed].map((count) => count.toLocaleString('en-US'))
  return `新增 ${a} 席、修改 ${m} 席、刪除 ${r} 席。確定要儲存嗎？`
}

function showSaveFailure(error: unknown): void {
  if (error instanceof ApiError && error.status === 409) {
    saveError.value = error.message
    canReload.value = true
  } else if (error instanceof ApiError && error.status === 429) {
    // 限流回應沒有進到 handler，資料一定沒變，保留草稿讓使用者稍後原樣再存
    saveError.value = '請求過於頻繁，請稍後再試'
  } else if (isUnknownResult(error)) {
    saveError.value = UNKNOWN_RESULT
    canReload.value = true
  } else {
    saveError.value = toErrorMessage(error, '儲存座位圖失敗')
  }
}

async function save(): Promise<void> {
  const current = draft.value
  const loaded = detail.value
  if (!current || !loaded || !isDirty.value || isBusy.value || isConfirming.value) return

  validationError.value = getSaveError(current, loaded.isUsedByEvents)
  if (validationError.value) return

  const sequence = latestLoadSequence
  isConfirming.value = true
  const isConfirmed = await isAccepted(describeChanges(loaded.isUsedByEvents, current), '確認儲存', '確定儲存')
  isConfirming.value = false
  if (!isConfirmed || sequence !== latestLoadSequence || !authStore.isAuthenticated) return

  clearSaveError()
  isSaving.value = true
  try {
    if (loaded.isUsedByEvents) {
      await updateSeatMapRows(loaded.id, loaded.version, toChangedRows(current))
    } else {
      await replaceSeatMapSeats(loaded.id, loaded.version, toReplaceSeats(current))
    }
    // 期間已離開或換到另一張座位圖時，結果不可套用到目前畫面
    if (sequence !== latestLoadSequence) return
    isSaved.value = true
    ElMessage.success('已儲存座位圖')
    await load()
  } catch (error) {
    if (sequence === latestLoadSequence) showSaveFailure(error)
  } finally {
    isSaving.value = false
  }
}

async function reload(): Promise<void> {
  if (isBusy.value) return
  if (!(await isAccepted('重新載入會放棄目前的變更。確定要重新載入嗎？', '重新載入', '重新載入'))) return
  await load(true)
}

async function canLeave(): Promise<boolean> {
  // 已登出或登入失效時一定要能到登入頁
  if (!authStore.isAuthenticated || !isDirty.value) return true
  return isAccepted('有尚未儲存的變更，離開後會遺失。確定要離開嗎？', '離開編輯頁', '離開', '留在此頁')
}

onBeforeRouteLeave(canLeave)
onBeforeRouteUpdate((to, from) => to.params.seatMapId === from.params.seatMapId || canLeave())

watch(
  () => route.params.seatMapId,
  (seatMapId) => {
    if (!seatMapId || route.name !== 'platform-seat-map-edit') return
    detail.value = null
    draft.value = null
    isSaved.value = false
    clearSaveError()
    void load()
  },
)

watch(
  () => authStore.isAuthenticated,
  (isAuthenticated) => {
    if (!isAuthenticated) ElMessageBox.close()
  },
)

function handleBeforeUnload(event: BeforeUnloadEvent): void {
  if (authStore.isAuthenticated && isDirty.value) event.preventDefault()
}

onMounted(() => {
  window.addEventListener('beforeunload', handleBeforeUnload)
  void load()
})

onUnmounted(() => {
  window.removeEventListener('beforeunload', handleBeforeUnload)
  latestLoadSequence += 1
})

const { retryWithFocus } = useRetryFocus()
const pageRef = ref<HTMLElement>()

function retryLoad(event: MouseEvent): Promise<void> {
  return retryWithFocus(
    event,
    () => load(),
    () => pageRef.value?.querySelector<HTMLElement>('.seatmap-retry, .seatmap-content'),
  )
}
</script>

<template>
  <div ref="pageRef" class="seat-map-edit-page">
    <h1>編輯座位圖</h1>
    <router-link class="back-to-list" :to="{ name: 'platform-seat-maps' }">返回座位圖清單</router-link>

    <el-alert v-if="isNotFound" class="notice" title="找不到這張座位圖" type="error" :closable="false" show-icon />
    <div v-else-if="loadError" class="notice">
      <el-alert :title="loadError" type="error" :closable="false" show-icon />
      <el-button class="seatmap-retry" @click="retryLoad">重試</el-button>
    </div>

    <div v-loading="isLoading" class="seatmap-content" role="group" aria-label="座位圖內容" tabindex="-1">
      <template v-if="detail && draft">
        <p class="identity">{{ detail.venueName }}・{{ formatSeatMapLabel(detail.ordinal, detail.seatCount) }}</p>
        <el-alert
          class="notice"
          :title="detail.isUsedByEvents ? USED_RULE : UNUSED_RULE"
          :type="detail.isUsedByEvents ? 'warning' : 'info'"
          :closable="false"
          show-icon
        />
        <!-- 重新載入後換掉元件，清掉上一份草稿留下的輸入與篩選 -->
        <SeatMapBulkEditPanel
          :key="`panel-${loadGeneration}`"
          :draft="draft"
          :is-used-by-events="detail.isUsedByEvents"
          :disabled="isBusy"
          @change="applyChange"
        />
        <SeatMapSeatTable
          :key="`table-${loadGeneration}`"
          :draft="draft"
          :is-used-by-events="detail.isUsedByEvents"
          :disabled="isBusy"
          @change="applyChange"
        />

        <div class="save-bar">
          <div v-if="displayedSaveError" class="save-error" role="alert">
            <el-alert :title="displayedSaveError" type="error" :closable="false" show-icon />
            <el-button v-if="canReload" class="seatmap-reload" :disabled="isBusy" @click="reload">重新載入</el-button>
          </div>
          <div class="save-actions">
            <span class="change-count" aria-live="polite">未儲存的變更：{{ summary.total.toLocaleString('en-US') }}</span>
            <el-button class="seatmap-save" type="primary" :loading="isSaving" :disabled="!isDirty || isBusy" @click="save">
              儲存
            </el-button>
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.notice {
  margin: 12px 0;
}
.identity {
  font-weight: 700;
  overflow-wrap: anywhere;
}
.seatmap-retry,
.seatmap-reload {
  margin-top: 8px;
}
.save-bar {
  position: sticky;
  bottom: 0;
  z-index: 10;
  margin-top: 16px;
  padding: 12px 0;
  border-top: 1px solid var(--el-border-color);
  background: var(--el-bg-color);
}
.save-error {
  margin-bottom: 8px;
}
.save-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
