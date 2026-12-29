<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { getPosterImage, getPosters, restorePoster, takeDownPoster } from '../../api/posters'
import { ApiError } from '../../api/httpClient'
import type { AdminPoster } from '../../types/apiResponses'
import { isUnknownResult, toErrorMessage } from '../../utils/errors'
import { formatDateTimeDisplay } from '../../utils/compactDateTime'
import { useRetryFocus } from '../../composables/useRetryFocus'

const usageDescription =
  '下架海報只會隱藏圖片，用於處理不當或失效的海報。活動照常販售，已售出的票券不受影響；買家會看到沒有海報的樣式，之後可以恢復顯示。'

const posters = ref<AdminPoster[]>([])
const loadedAtMs = ref(Date.now())
const hasLoaded = ref(false)
const loading = ref(false)
const listError = ref('')
const failedImageEventIds = ref(new Set<string>())

const currentPage = ref(1)
const loadedPage = ref(1)
const pageSize = ref(20)
const totalCount = ref(0)
let latestRequestSequence = 0
let latestLoad: Promise<boolean> = Promise.resolve(true)

const adminImageUrls = ref(new Map<string, string>())
// 重新載入或離開頁面時遞增，讓晚到的圖片回應直接丟棄、不建立 blob: 資源
let imageGeneration = 0
let isUnmounted = false

// 已下架的海報公開端點讀不到，而 <img> 不能帶登入資訊，只能改用 API 取得後轉成 blob: 網址
function needsAdminImage(poster: AdminPoster): boolean {
  return poster.isTakenDown && poster.imageUrl?.startsWith('/api/posters/') === true
}

function thumbnailSource(poster: AdminPoster): string | undefined {
  return needsAdminImage(poster) ? adminImageUrls.value.get(poster.eventId) : (poster.imageUrl ?? undefined)
}

function releaseAdminImages(): void {
  imageGeneration++
  adminImageUrls.value.forEach((url) => URL.revokeObjectURL(url))
  adminImageUrls.value = new Map()
}

async function loadAdminImage(eventId: string): Promise<void> {
  const generation = imageGeneration
  try {
    const blob = await getPosterImage(eventId)
    if (generation === imageGeneration) adminImageUrls.value.set(eventId, URL.createObjectURL(blob))
  } catch {
    if (generation === imageGeneration) failedImageEventIds.value.add(eventId)
  }
}

onBeforeUnmount(() => {
  isUnmounted = true
  releaseAdminImages()
})

// 以遞增序號丟棄過期回應；失敗時頁碼退回上一個成功載入的頁，避免分頁元件與表格內容不一致。
async function fetchPage(page: number): Promise<boolean> {
  const requestSequence = ++latestRequestSequence
  loading.value = true
  listError.value = ''
  try {
    const result = await getPosters(page)
    // 被較新的查詢取代時，清單是否更新成功由較新的那次決定
    if (requestSequence !== latestRequestSequence) return latestLoad
    if (isUnmounted) return true
    releaseAdminImages()
    loadedAtMs.value = Date.now()
    hasLoaded.value = true
    failedImageEventIds.value = new Set()
    posters.value = result.items
    pageSize.value = result.pageSize
    totalCount.value = result.totalCount
    loadedPage.value = page
    currentPage.value = page
    result.items.filter(needsAdminImage).forEach((poster) => void loadAdminImage(poster.eventId))
    return true
  } catch (error) {
    if (requestSequence !== latestRequestSequence) return latestLoad
    listError.value = toErrorMessage(error, '載入海報清單失敗')
    currentPage.value = loadedPage.value
    return false
  } finally {
    if (requestSequence === latestRequestSequence) loading.value = false
  }
}

function loadPage(page: number): Promise<boolean> {
  latestLoad = fetchPage(page)
  return latestLoad
}

function handlePageChange(page: number): void {
  currentPage.value = page
  void loadPage(page)
}

onMounted(() => void loadPage(currentPage.value))

const isEmpty = computed(() => hasLoaded.value && !loading.value && !listError.value && totalCount.value === 0)

const { retryWithFocus } = useRetryFocus()
const pageRef = ref<HTMLElement>()

function retryList(event: MouseEvent): Promise<void> {
  return retryWithFocus(
    event,
    async () => {
      await loadPage(currentPage.value)
    },
    () => pageRef.value?.querySelector<HTMLElement>('.poster-retry, .poster-list'),
  )
}

type PosterAction = 'takeDown' | 'restore'

const isDialogOpen = ref(false)
const action = ref<PosterAction>('takeDown')
const target = ref<AdminPoster | null>(null)
const reason = ref('')
const reasonError = ref('')
const submitError = ref('')
const isSubmitting = ref(false)

function openDialog(nextAction: PosterAction, poster: AdminPoster): void {
  action.value = nextAction
  target.value = poster
  reason.value = ''
  reasonError.value = ''
  submitError.value = ''
  isDialogOpen.value = true
}

function closeUnlessSubmitting(done: () => void): void {
  if (!isSubmitting.value) done()
}

async function submit(): Promise<void> {
  const poster = target.value
  if (!poster || isSubmitting.value) return

  const isTakeDown = action.value === 'takeDown'
  const trimmedReason = reason.value.trim()
  reasonError.value = isTakeDown && !trimmedReason ? '請輸入下架原因' : ''
  if (reasonError.value) return

  submitError.value = ''
  isSubmitting.value = true
  try {
    if (isTakeDown) {
      await takeDownPoster(poster.eventId, trimmedReason)
    } else {
      await restorePoster(poster.eventId)
    }
    isDialogOpen.value = false
    ElMessage.success(isTakeDown ? '已下架海報' : '已恢復顯示海報')
    await loadPage(currentPage.value)
  } catch (error) {
    const fallback = isTakeDown ? '下架海報失敗' : '恢復顯示失敗'
    if (isUnknownResult(error)) {
      isDialogOpen.value = false
      const isListRefreshed = await loadPage(currentPage.value)
      ElMessage.warning(
        isListRefreshed
          ? '未收到處理結果，請依最新清單確認海報狀態。'
          : '未收到處理結果，海報清單也更新失敗。請重新整理頁面，確認海報狀態後再操作。',
      )
    } else if (error instanceof ApiError && (error.status === 404 || error.status === 409)) {
      // 海報狀態已與畫面不同，留著對話框只會讓人重送同一個必定失敗的請求
      isDialogOpen.value = false
      ElMessage.error(toErrorMessage(error, fallback))
      await loadPage(currentPage.value)
    } else {
      submitError.value = toErrorMessage(error, fallback)
    }
  } finally {
    isSubmitting.value = false
  }
}
</script>

<template>
  <div ref="pageRef" class="poster-management-page">
    <h1>海報管理</h1>
    <p class="description">{{ usageDescription }}</p>

    <div v-if="listError" class="list-error">
      <el-alert :title="listError" type="error" :closable="false" show-icon />
      <el-button class="poster-retry" @click="retryList">重試</el-button>
    </div>

    <div class="poster-list" role="group" aria-label="海報清單" tabindex="-1">
      <el-table v-loading="loading" :data="posters" row-key="eventId">
        <template #empty>
          <span v-if="isEmpty">目前沒有設定海報的活動。</span>
          <span v-else />
        </template>
        <el-table-column label="海報" width="120">
          <template #default="{ row }">
            <!-- 圖片的 src 必須排在最後：WebKit 在設定 src 當下就發出請求，之後才設定的 referrerpolicy、loading 來不及生效。 -->
            <span v-if="!row.imageUrl" class="image-failed">圖片沒有存到本站，買家看不到</span>
            <span v-else-if="failedImageEventIds.has(row.eventId)" class="image-failed">圖片無法載入</span>
            <img
              v-else-if="thumbnailSource(row)"
              class="thumbnail"
              :alt="`${row.title} 的海報`"
              referrerpolicy="no-referrer"
              loading="lazy"
              :src="thumbnailSource(row)"
              @error="failedImageEventIds.add(row.eventId)"
            />
          </template>
        </el-table-column>
        <el-table-column label="活動" min-width="220">
          <template #default="{ row }">
            <div class="wrap">{{ row.title }}</div>
            <div class="wrap secondary">主辦方：{{ row.organizerName }}</div>
            <div class="secondary" :title="formatDateTimeDisplay(row.startAtUtc, loadedAtMs).title">
              活動時間：{{ formatDateTimeDisplay(row.startAtUtc, loadedAtMs).text }}
            </div>
          </template>
        </el-table-column>
        <el-table-column label="海報網址" min-width="220">
          <!-- 網址由主辦方輸入，可能是惡意內容，只以文字呈現，不可做成連結 -->
          <template #default="{ row }"><span class="poster-url">{{ row.posterUrl }}</span></template>
        </el-table-column>
        <el-table-column label="狀態" min-width="200">
          <template #default="{ row }">
            <template v-if="row.isTakenDown">
              <el-tag type="danger">已下架</el-tag>
              <div class="secondary" :title="formatDateTimeDisplay(row.takenDownAtUtc, loadedAtMs).title">
                下架時間：{{ formatDateTimeDisplay(row.takenDownAtUtc, loadedAtMs).text }}
              </div>
              <div class="wrap secondary">操作者：{{ row.takenDownByDisplayName ?? '—' }}</div>
              <div class="wrap secondary">原因：{{ row.takedownReason }}</div>
            </template>
            <el-tag v-else type="success">顯示中</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="130">
          <template #default="{ row }">
            <el-button v-if="row.isTakenDown" :disabled="isSubmitting" @click="openDialog('restore', row)">
              恢復顯示
            </el-button>
            <el-button v-else type="danger" plain :disabled="isSubmitting" @click="openDialog('takeDown', row)">
              下架海報
            </el-button>
          </template>
        </el-table-column>
      </el-table>
    </div>

    <el-pagination
      v-if="totalCount > pageSize"
      class="pagination"
      layout="total, prev, pager, next"
      :total="totalCount"
      :page-size="pageSize"
      :current-page="currentPage"
      @current-change="handlePageChange"
    />

    <el-dialog
      v-model="isDialogOpen"
      :title="action === 'takeDown' ? '下架海報' : '恢復顯示'"
      width="min(640px, calc(100% - 32px))"
      :close-on-click-modal="false"
      :show-close="!isSubmitting"
      :before-close="closeUnlessSubmitting"
    >
      <p class="wrap">活動：{{ target?.title }}</p>
      <el-alert v-if="submitError" class="submit-error" :title="submitError" type="error" :closable="false" show-icon />
      <template v-if="action === 'takeDown'">
        <p>{{ usageDescription }}</p>
        <el-form label-position="top" @submit.prevent>
          <el-form-item label="下架原因" required :error="reasonError">
            <el-input v-model="reason" type="textarea" :rows="3" maxlength="500" show-word-limit :disabled="isSubmitting" />
          </el-form-item>
        </el-form>
      </template>
      <p v-else>買家會重新看到這張海報</p>

      <template #footer>
        <div class="actions">
          <el-button :disabled="isSubmitting" @click="isDialogOpen = false">取消</el-button>
          <el-button
            :type="action === 'takeDown' ? 'danger' : 'primary'"
            :loading="isSubmitting"
            :disabled="isSubmitting"
            @click="submit"
          >
            {{ action === 'takeDown' ? '確認下架' : '確認恢復' }}
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.list-error {
  margin-bottom: 16px;
}
.poster-retry {
  margin-top: 8px;
}
.thumbnail {
  display: block;
  width: 96px;
  height: 72px;
  object-fit: contain;
}
.image-failed,
.secondary {
  color: var(--el-text-color-secondary);
}
/* 網址與使用者輸入可能是沒有空白的長字串 */
.wrap,
.poster-url {
  overflow-wrap: anywhere;
}
.pagination {
  margin-top: 16px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
.submit-error {
  margin-bottom: 16px;
}
.actions {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
.actions .el-button + .el-button {
  margin-left: 0;
}
</style>
