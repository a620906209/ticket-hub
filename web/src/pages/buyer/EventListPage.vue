<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getEvents } from '../../api/events'
import type { EventSummary } from '../../types/apiResponses'
import { formatCurrency } from '../../utils/currency'
import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'
import { toErrorMessage } from '../../utils/errors'
import { useRetryFocus } from '../../composables/useRetryFocus'
import { getSalesStatus } from '../../utils/salesWindow'
import SalesStatusTag from '../../components/SalesStatusTag.vue'

const events = ref<EventSummary[]>([])
const loading = ref(false)
const errorMessage = ref('')
const currentPage = ref(1)
const loadedPage = ref(1)
const pageSize = ref(20)
const totalCount = ref(0)
// 首次載入失敗時沒有任何可顯示的內容，要與「換頁失敗但保留舊內容」區分（BW-LIST-PAGE-005／006）
const hasLoadedPage = ref(false)
// 失敗後 currentPage 會退回已載入的頁，重試要查的是失敗的那一頁，須另外記住。
const failedPage = ref(1)
let latestRequestSequence = 0
// 列表只在載入時計算一次販售狀態，不需每秒更新（停留跨越邊界時以詳情頁的即時判斷為準）
const loadedAtMs = ref(Date.now())
// 只在新資料寫入時清空：送出請求時就清空的話，等待期間會再出現破圖
const failedPosterEventIds = ref(new Set<string>())

// 以遞增序號丟棄過期回應；空頁且 totalCount > 0 時只重試一次改請求最後一頁；失敗時頁碼退回上一個成功載入的頁，
// 避免分頁元件與卡片內容不一致（與後台列表同一套處理，public-event-list-pagination design.md）。
async function loadPage(page: number): Promise<void> {
  const requestSequence = ++latestRequestSequence
  loading.value = true
  errorMessage.value = ''
  try {
    let result = await getEvents(page)
    if (requestSequence !== latestRequestSequence) {
      return
    }
    let resolvedPage = page
    if (result.items.length === 0 && result.totalCount > 0) {
      resolvedPage = Math.ceil(result.totalCount / result.pageSize)
      result = await getEvents(resolvedPage)
      if (requestSequence !== latestRequestSequence) {
        return
      }
    }
    events.value = result.items
    failedPosterEventIds.value = new Set()
    pageSize.value = result.pageSize
    totalCount.value = result.totalCount
    loadedPage.value = resolvedPage
    currentPage.value = resolvedPage
    hasLoadedPage.value = true
    loadedAtMs.value = Date.now()
  } catch (error) {
    if (requestSequence !== latestRequestSequence) {
      return
    }
    errorMessage.value = toErrorMessage(error, '載入活動列表失敗')
    failedPage.value = page
    currentPage.value = loadedPage.value
  } finally {
    if (requestSequence === latestRequestSequence) {
      loading.value = false
    }
  }
}

function handlePageChange(page: number): Promise<void> {
  currentPage.value = page
  return loadPage(page)
}

async function handleRetry(): Promise<void> {
  // 按鈕要等畫面更新才消失，連按時不可送出第二次請求
  if (loading.value) return
  await handlePageChange(failedPage.value)
}

const { retryWithFocus } = useRetryFocus()
const pageRef = ref<HTMLElement>()

function findRetryFocusTarget(): HTMLElement | null | undefined {
  return pageRef.value?.querySelector<HTMLElement>('.load-retry') ?? pageRef.value?.querySelector<HTMLElement>('h1')
}

function formatPriceRange({ minTicketPrice, maxTicketPrice }: EventSummary): string {
  // 滾動更新期間舊版 api 不回傳這兩個欄位，== null 同時涵蓋 undefined
  if (minTicketPrice == null || maxTicketPrice == null) {
    return '票價尚未公布'
  }
  const minimum = formatCurrency(minTicketPrice)
  return minTicketPrice === maxTicketPrice ? minimum : `${minimum}～${formatCurrency(maxTicketPrice)}`
}

onMounted(() => loadPage(currentPage.value))
</script>

<template>
  <div ref="pageRef" class="event-list-page">
    <h1 tabindex="-1">活動列表</h1>
    <div v-if="errorMessage" class="load-error">
      <el-alert :title="errorMessage" type="error" :closable="false" show-icon />
      <el-button class="load-retry" @click="(event: MouseEvent) => retryWithFocus(event, handleRetry, findRetryFocusTarget)">重試</el-button>
    </div>
    <el-empty v-if="hasLoadedPage && totalCount === 0" description="目前沒有活動" />
    <div v-else-if="hasLoadedPage || !errorMessage" v-loading="loading" class="event-grid">
      <router-link v-for="event in events" :key="event.id" :to="`/events/${event.id}`" class="event-card">
        <!-- src 必須排在最後：WebKit 在設定 src 當下就發出請求，之後才設定的 referrerpolicy、loading 來不及生效。 -->
        <img
          v-if="event.posterUrl && !failedPosterEventIds.has(event.id)"
          class="poster"
          alt=""
          loading="lazy"
          referrerpolicy="no-referrer"
          :src="event.posterUrl"
          @error="failedPosterEventIds.add(event.id)"
        />
        <h2>{{ event.title }}</h2>
        <p>{{ formatDateTimeWithWeekday(event.startAtUtc) }}</p>
        <p class="venue">{{ event.venueName }}</p>
        <p class="price">{{ formatPriceRange(event) }}</p>
        <SalesStatusTag class="sales-status" :status="getSalesStatus(event, loadedAtMs)" />
      </router-link>
    </div>
    <el-pagination
      v-if="hasLoadedPage && totalCount > pageSize"
      class="event-pagination"
      layout="total, prev, pager, next"
      :total="totalCount"
      :page-size="pageSize"
      :current-page="currentPage"
      @current-change="handlePageChange"
    />
  </div>
</template>

<style scoped>
.event-list-page {
  max-width: 1080px;
  margin: 32px auto;
  padding: 0 16px;
}
.load-error {
  margin-bottom: 16px;
}
.load-retry {
  margin-top: 8px;
}
.event-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  gap: 16px;
  margin-top: 24px;
}
.event-pagination {
  margin-top: 24px;
  justify-content: center;
}
.event-card {
  display: block;
  padding: 20px;
  border-radius: 8px;
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  text-decoration: none;
  color: var(--color-text);
  transition:
    border-color 0.2s,
    box-shadow 0.2s;
}
.event-card:hover {
  border-color: var(--color-primary);
  box-shadow: 0 2px 8px rgb(0 0 0 / 6%);
}
.poster {
  display: block;
  width: 100%;
  aspect-ratio: 16 / 9;
  object-fit: cover;
  margin-bottom: 12px;
  border-radius: 4px;
}
.event-card h2 {
  margin: 0 0 8px;
  font-size: 18px;
  overflow-wrap: anywhere;
}
.event-card p {
  margin: 0;
  color: var(--color-text-secondary);
  font-size: 14px;
}
.event-card .venue {
  margin-top: 4px;
  overflow-wrap: anywhere;
}
.event-card .price {
  margin-top: 8px;
  color: var(--color-text);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.event-card .sales-status {
  margin-top: 8px;
}
</style>
