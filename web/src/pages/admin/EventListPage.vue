<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { getAdminEvents, getVenues } from '../../api/admin'
import { getTicketTypes } from '../../api/events'
import type { AdminEventSummary, TicketType } from '../../types/apiResponses'
import { toErrorMessage } from '../../utils/errors'
import { useRetryFocus } from '../../composables/useRetryFocus'
import { formatDateTimeDisplay, formatSalesPeriodDisplay } from '../../utils/compactDateTime'
import { getSalesStatus } from '../../utils/salesWindow'
import SalesStatusTag from '../../components/SalesStatusTag.vue'
import SeatSalesProgress from '../../components/SeatSalesProgress.vue'
import TicketTypeDrawer from './TicketTypeDrawer.vue'

const events = ref<AdminEventSummary[]>([])

// 精簡時間與販售狀態都以列表載入完成的時間判定，畫面停留期間不自行變動（design.md 決策 4）
const loadedAtMs = ref(Date.now())
const hasLoaded = ref(false)
const loading = ref(false)
const listError = ref('')

const currentPage = ref(1)
const loadedPage = ref(1)
const pageSize = ref(20)
const totalCount = ref(0)
let latestRequestSequence = 0

// 以遞增序號丟棄過期回應；空頁且 totalCount > 0 時只重試一次改請求最後一頁；失敗時頁碼退回上一個成功載入的頁，
// 避免分頁元件與表格內容不一致（order-list-pagination design.md 決策 7，admin-event-list-pagination 決策 6）。
async function loadPage(page: number): Promise<void> {
  const requestSequence = ++latestRequestSequence
  loading.value = true
  listError.value = ''
  try {
    let result = await getAdminEvents(page)
    if (requestSequence !== latestRequestSequence) {
      return
    }
    let resolvedPage = page
    if (result.items.length === 0 && result.totalCount > 0) {
      resolvedPage = Math.ceil(result.totalCount / result.pageSize)
      result = await getAdminEvents(resolvedPage)
      if (requestSequence !== latestRequestSequence) {
        return
      }
    }
    loadedAtMs.value = Date.now()
    hasLoaded.value = true
    events.value = result.items
    pageSize.value = result.pageSize
    totalCount.value = result.totalCount
    loadedPage.value = resolvedPage
    currentPage.value = resolvedPage
  } catch (error) {
    if (requestSequence !== latestRequestSequence) {
      return
    }
    listError.value = toErrorMessage(error, '載入活動列表失敗')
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

// 場館名稱另外查，與活動列表各自處理失敗，場地查詢失敗不能讓活動列表無法顯示（frontend-minor-polish design.md 決策 1）。
// 兩者都只在 onMounted 呼叫一次，不存在舊回應覆蓋新結果的情況，不加過期回應防護。
const venueNamesById = ref<Map<string, string> | null>(null)
const isVenueLookupFailed = ref(false)

async function loadVenueNames(): Promise<void> {
  try {
    const venues = await getVenues()
    venueNamesById.value = new Map(venues.map((venue) => [venue.id, venue.name]))
  } catch {
    // 錯誤不需提示或記錄：「場館」欄顯示「無法載入場館名稱」就是對這個失敗的處理
    isVenueLookupFailed.value = true
  }
}

function getVenueLabel(venueId: string): string {
  if (isVenueLookupFailed.value) return '無法載入場館名稱'
  if (!venueNamesById.value) return '載入中…'
  return venueNamesById.value.get(venueId) ?? '未知場館'
}

onMounted(() => {
  void loadPage(currentPage.value)
  void loadVenueNames()
})

// 只在查詢成功後判定「沒有活動」，載入中或失敗時不可引導使用者建立（AWU-EMPTY-003）
const isEmpty = computed(() => hasLoaded.value && !loading.value && !listError.value && totalCount.value === 0)

const isDrawerOpen = ref(false)
const drawerEvent = ref<AdminEventSummary | null>(null)

function openTicketTypeDrawer(event: AdminEventSummary): void {
  drawerEvent.value = event
  isDrawerOpen.value = true
}

// 每個活動的票種清單各自快取，展開列時才查詢（見 admin-web-ui spec「Admin 可透過介面管理場館與座位圖」
// 對座位圖摘要展開的既定慣例）。抽屜建立票種後走同一份快取重查，展開列與抽屜看到的是同一個結果。
const ticketTypesByEvent = reactive<Record<string, TicketType[]>>({})
const ticketTypesLoadingByEvent = reactive<Record<string, boolean>>({})
const ticketTypesErrorByEvent = reactive<Record<string, string>>({})
const ticketTypesRequestSequence: Record<string, number> = {}

async function reloadTicketTypes(eventId: string): Promise<TicketType[]> {
  const requestSequence = (ticketTypesRequestSequence[eventId] ?? 0) + 1
  ticketTypesRequestSequence[eventId] = requestSequence
  // 重查前就丟掉舊清單：建立結果不明或重查失敗時，舊清單會讓人誤以為沒建立成功而重複建立
  delete ticketTypesByEvent[eventId]
  delete ticketTypesErrorByEvent[eventId]
  ticketTypesLoadingByEvent[eventId] = true
  try {
    const ticketTypes = await getTicketTypes(eventId)
    if (requestSequence === ticketTypesRequestSequence[eventId]) {
      ticketTypesByEvent[eventId] = ticketTypes
    }
    return ticketTypes
  } catch (error) {
    if (requestSequence === ticketTypesRequestSequence[eventId]) {
      ticketTypesErrorByEvent[eventId] = toErrorMessage(error, '載入票種清單失敗')
    }
    throw error
  } finally {
    if (requestSequence === ticketTypesRequestSequence[eventId]) {
      ticketTypesLoadingByEvent[eventId] = false
    }
  }
}

// 在抽屜送出過建立的活動，之後每次展開都重新查詢：結果不明時後端可能在抽屜重查之後才完成建立，
// 沿用當時的清單會讓人誤以為沒建立成功而重複建立
const eventsRequeriedOnExpand = new Set<string>()

function reloadTicketTypesAfterCreate(eventId: string): Promise<TicketType[]> {
  eventsRequeriedOnExpand.add(eventId)
  return reloadTicketTypes(eventId)
}

async function loadTicketTypesOnExpand(eventId: string): Promise<void> {
  const hasUsableTicketTypes = ticketTypesByEvent[eventId] || ticketTypesLoadingByEvent[eventId]
  if (hasUsableTicketTypes && !eventsRequeriedOnExpand.has(eventId)) return
  // 錯誤訊息已記在 ticketTypesErrorByEvent 並顯示於展開列
  await reloadTicketTypes(eventId).catch(() => undefined)
}

const { retryWithFocus } = useRetryFocus()
const pageRef = ref<HTMLElement>()

function retryTicketTypes(event: MouseEvent, eventId: string): Promise<void> {
  // 依屬性限定同一列；該列已收合時兩者都不存在，焦點不移動
  const row = `[data-event-id="${eventId}"]`
  return retryWithFocus(
    event,
    () => loadTicketTypesOnExpand(eventId),
    () => pageRef.value?.querySelector<HTMLElement>(`${row} .ticket-types-retry, .ticket-type-list${row}`),
  )
}

function handleExpandChange(row: AdminEventSummary, expandedRows: AdminEventSummary[]): void {
  if (expandedRows.some((expanded) => expanded.id === row.id)) {
    void loadTicketTypesOnExpand(row.id)
  }
}
</script>

<template>
  <div ref="pageRef" class="admin-event-list-page">
    <div class="header">
      <h1>活動管理</h1>
      <router-link :to="{ name: 'admin-event-create' }">
        <el-button type="primary">建立活動</el-button>
      </router-link>
    </div>

    <el-alert v-if="listError" :title="listError" type="error" show-icon style="margin-bottom: 16px" />
    <!-- 欄寬依內容分配：販售期間的文案長度相差很大，固定欄寬不是折行就是擠壓其他欄 -->
    <el-table
      v-loading="loading"
      class="events-table"
      :data="events"
      table-layout="auto"
      @expand-change="handleExpandChange"
    >
      <template #empty>
        <div v-if="isEmpty">
          <p>還沒有活動，建立第一個</p>
          <router-link :to="{ name: 'admin-event-create' }">
            <el-button type="primary">建立活動</el-button>
          </router-link>
        </div>
        <span v-else-if="hasLoaded && !loading && !listError">目前沒有活動</span>
        <span v-else />
      </template>
      <el-table-column type="expand">
        <template #default="{ row }">
          <div v-if="ticketTypesErrorByEvent[row.id]" :data-event-id="row.id">
            <el-alert :title="ticketTypesErrorByEvent[row.id]" type="error" :closable="false" show-icon />
            <el-button class="ticket-types-retry" @click="(event: MouseEvent) => retryTicketTypes(event, row.id)">重試</el-button>
          </div>
          <div v-else class="ticket-type-list" role="group" aria-label="票種清單" tabindex="-1" :data-event-id="row.id">
            <el-table
              v-loading="ticketTypesLoadingByEvent[row.id]"
              :data="ticketTypesByEvent[row.id] ?? []"
              :empty-text="ticketTypesLoadingByEvent[row.id] ? '載入中…' : '尚無票種'"
            >
              <el-table-column prop="zoneCode" label="票種名稱／分區代碼" />
              <el-table-column label="票價">
                <template #default="{ row: ticketType }">NT$ {{ ticketType.price }}</template>
              </el-table-column>
              <el-table-column label="模式">
                <template #default="{ row: ticketType }">{{ ticketType.requiresSeat ? '座位制' : '計數制' }}</template>
              </el-table-column>
              <el-table-column label="可售總量">
                <template #default="{ row: ticketType }">{{ ticketType.requiresSeat ? '—' : ticketType.availableQuantity }}</template>
              </el-table-column>
            </el-table>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="活動名稱">
        <template #default="{ row }">
          {{ row.title }}
          <el-tag v-if="row.isRealNameRequired" size="small" type="info">需實名</el-tag>
        </template>
      </el-table-column>
      <el-table-column label="販售狀態" width="100">
        <template #default="{ row }"><SalesStatusTag :status="getSalesStatus(row, loadedAtMs)" is-closed-dark /></template>
      </el-table-column>
      <el-table-column label="開始時間">
        <template #default="{ row }">
          <span class="start-at" :title="formatDateTimeDisplay(row.startAtUtc, loadedAtMs).title">{{
            formatDateTimeDisplay(row.startAtUtc, loadedAtMs).text
          }}</span>
        </template>
      </el-table-column>
      <el-table-column label="販售期間">
        <template #default="{ row }">
          <span
            class="sales-window"
            :title="formatSalesPeriodDisplay(row.salesStartAtUtc, row.salesEndAtUtc, loadedAtMs).title"
          >{{ formatSalesPeriodDisplay(row.salesStartAtUtc, row.salesEndAtUtc, loadedAtMs).text }}</span>
        </template>
      </el-table-column>
      <el-table-column label="場館">
        <template #default="{ row }"><span class="venue-name">{{ getVenueLabel(row.venueId) }}</span></template>
      </el-table-column>
      <el-table-column label="建立者">
        <template #default="{ row }">{{ row.createdByDisplayName ?? '—' }}</template>
      </el-table-column>
      <el-table-column label="建立時間">
        <template #default="{ row }">
          <span class="created-at" :title="formatDateTimeDisplay(row.createdAtUtc, loadedAtMs).title">{{
            formatDateTimeDisplay(row.createdAtUtc, loadedAtMs).text
          }}</span>
        </template>
      </el-table-column>
      <el-table-column label="售票狀況" width="220">
        <template #default="{ row }">
          <SeatSalesProgress
            :event-name="row.title"
            :available-seat-count="row.availableSeatCount"
            :held-seat-count="row.heldSeatCount"
            :sold-seat-count="row.soldSeatCount"
          />
        </template>
      </el-table-column>
      <el-table-column label="操作" width="220">
        <template #default="{ row }">
          <div class="event-actions">
            <el-button class="create-ticket-type" @click="openTicketTypeDrawer(row)">建立票種</el-button>
            <router-link :to="{ name: 'admin-sales-report', params: { eventId: row.id } }">
              <el-button>銷售報表</el-button>
            </router-link>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-if="totalCount > pageSize"
      class="pagination"
      layout="total, prev, pager, next"
      :total="totalCount"
      :page-size="pageSize"
      :current-page="currentPage"
      @current-change="handlePageChange"
    />

    <TicketTypeDrawer v-model="isDrawerOpen" :event="drawerEvent" :reload-ticket-types="reloadTicketTypesAfterCreate" />
  </div>
</template>

<style scoped>
.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}
.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.create-ticket-type {
  margin-right: 8px;
}
.ticket-types-retry {
  margin-top: 8px;
}
.start-at,
.sales-window,
.created-at,
.event-actions,
.events-table :deep(thead .cell) {
  white-space: nowrap;
}
/* 中文可以逐字折行，沒有下限時場館欄會在窄畫面被壓成一字一行 */
.venue-name {
  display: inline-block;
  min-width: 5em;
}
</style>
