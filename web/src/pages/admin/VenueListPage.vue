<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { getSeatMapById, getVenueById, getVenues } from '../../api/admin'
import type { SeatDetail, SeatMapSummary, VenueSummary } from '../../types/apiResponses'
import { toErrorMessage } from '../../utils/errors'
import { useRetryFocus } from '../../composables/useRetryFocus'
import { buildSeatMapOptions, type SeatMapOption } from '../../utils/seatMapLabel'
import SeatMapCreateDialog from './SeatMapCreateDialog.vue'
import VenueCreateDialog from './VenueCreateDialog.vue'

const venues = ref<VenueSummary[]>([])
const venuesLoading = ref(false)
const venuesError = ref('')
const hasLoadedVenues = ref(false)
// 建立流程會連續觸發多次重新查詢，只套用最後一次的回應
let venuesRequestSequence = 0

async function loadVenues(): Promise<void> {
  const sequence = ++venuesRequestSequence
  venuesLoading.value = true
  venuesError.value = ''
  try {
    const result = await getVenues()
    if (sequence !== venuesRequestSequence) return
    venues.value = result
    hasLoadedVenues.value = true
  } catch (error) {
    if (sequence !== venuesRequestSequence) return
    venuesError.value = toErrorMessage(error, '載入場館列表失敗')
  } finally {
    if (sequence === venuesRequestSequence) {
      venuesLoading.value = false
    }
  }
}

onMounted(loadVenues)

// 查詢尚未完成或失敗時不可宣稱「還沒有場館」
const isEmpty = computed(
  () => hasLoadedVenues.value && !venuesLoading.value && !venuesError.value && venues.value.length === 0,
)

const selectedVenueId = ref('')
const selectedVenueSeatMaps = ref<SeatMapOption[]>([])
const selectedVenueDetailName = ref('')
// 剛建立的場館在列表刷新完成前（或刷新失敗時）不在列表內，改用明細的名稱
const selectedVenueName = computed(
  () => venues.value.find((venue) => venue.id === selectedVenueId.value)?.name ?? selectedVenueDetailName.value,
)
const venueDetailLoading = ref(false)
const venueDetailError = ref('')
// 查詢中或失敗時清單也是空的，不可宣稱沒有座位圖；回傳空字串而非 undefined，否則表格會改顯示預設的空白文字
const seatMapEmptyText = computed(() =>
  venueDetailLoading.value || venueDetailError.value ? '' : '這個場館還沒有任何座位圖',
)
// 只套用最後一次查詢的回應：快速切換場館，或同一場館在建立後重新查詢時，較舊的回應可能較晚抵達
let venueDetailRequestSequence = 0

async function loadSelectedVenueDetail(): Promise<void> {
  const venueId = selectedVenueId.value
  if (!venueId) return
  const sequence = ++venueDetailRequestSequence
  venueDetailLoading.value = true
  venueDetailError.value = ''
  try {
    const detail = await getVenueById(venueId)
    if (sequence !== venueDetailRequestSequence) return
    selectedVenueSeatMaps.value = buildSeatMapOptions(detail.seatMaps)
    selectedVenueDetailName.value = detail.name
  } catch (error) {
    if (sequence !== venueDetailRequestSequence) return
    venueDetailError.value = toErrorMessage(error, '載入場館明細失敗')
  } finally {
    if (sequence === venueDetailRequestSequence) {
      venueDetailLoading.value = false
    }
  }
}

// 後端尚未提供統計欄位時顯示「—」，不可顯示成 0（AWU-VENUE-LIST-004）
function formatCount(count: number | null | undefined): string {
  return count == null ? '—' : count.toLocaleString('en-US')
}

function selectVenue(venueId: string): void {
  selectedVenueId.value = venueId
  selectedVenueSeatMaps.value = []
  selectedVenueDetailName.value = ''
  loadSelectedVenueDetail()
}

interface SeatMapDetailState {
  loading: boolean
  error: string
  seats: SeatDetail[] | null
}

// 座位圖摘要只有 Id／座位數（decision 2），要看完整座位清單（分區代碼＋座位號碼）才呼叫
// getSeatMapById；用 seatMapId 當 key 快取，展開過的座位圖不重複打 API，查詢失敗時由使用者按「重試」重新查詢。
const seatMapDetails = reactive<Record<string, SeatMapDetailState>>({})

async function loadSeatMapDetail(seatMapId: string): Promise<void> {
  // 按鈕要等畫面更新才消失，連按時不可送出第二次請求
  if (seatMapDetails[seatMapId]?.loading) return

  seatMapDetails[seatMapId] = { loading: true, error: '', seats: null }
  try {
    const detail = await getSeatMapById(selectedVenueId.value, seatMapId)
    seatMapDetails[seatMapId] = { loading: false, error: '', seats: detail.seats }
  } catch (error) {
    seatMapDetails[seatMapId] = { loading: false, error: toErrorMessage(error, '載入座位清單失敗'), seats: null }
  }
}

const { retryWithFocus } = useRetryFocus()
const pageRef = ref<HTMLElement>()

function retrySeatMapDetail(event: MouseEvent, seatMapId: string): Promise<void> {
  // 依屬性限定同一列；該列已收合時兩者都不存在，焦點不移動
  const row = `[data-seat-map-id="${seatMapId}"]`
  return retryWithFocus(
    event,
    () => loadSeatMapDetail(seatMapId),
    () => pageRef.value?.querySelector<HTMLElement>(`${row} .seat-map-retry, .seat-detail-list${row}`),
  )
}

async function handleExpandSeatMap(seatMap: SeatMapSummary, expandedRows: SeatMapSummary[]): Promise<void> {
  const isExpanding = expandedRows.some((row) => row.id === seatMap.id)
  if (!isExpanding || seatMapDetails[seatMap.id]) return
  await loadSeatMapDetail(seatMap.id)
}

// 列表與選定場館的明細一起重新查詢：建立結果不明時，使用者靠這兩者確認是否已建立
function reload(): void {
  loadVenues()
  loadSelectedVenueDetail()
}

const isVenueDialogOpen = ref(false)
const isSeatMapDialogOpen = ref(false)
const seatMapDialogVenue = ref<VenueSummary | null>(null)

function openSeatMapDialog(venue: VenueSummary): void {
  seatMapDialogVenue.value = venue
  isSeatMapDialogOpen.value = true
}

function handleCompleted(venueId: string): void {
  selectVenue(venueId)
  loadVenues()
}
</script>

<template>
  <div ref="pageRef" class="venue-list-page">
    <div class="header">
      <h1>場館管理</h1>
      <div class="header-actions">
        <el-button type="primary" @click="isVenueDialogOpen = true">建立場館</el-button>
        <el-button :loading="venuesLoading" @click="reload">重新整理</el-button>
      </div>
    </div>
    <el-alert v-if="venuesError" :title="venuesError" type="error" show-icon style="margin-bottom: 16px" />
    <el-table
      v-loading="venuesLoading"
      class="venue-table"
      :data="venues"
      highlight-current-row
      @row-click="(row: VenueSummary) => selectVenue(row.id)"
    >
      <el-table-column prop="name" label="名稱" min-width="160" />
      <el-table-column label="活動數（本主辦方）" min-width="150">
        <template #default="{ row }">{{ formatCount(row.eventCount) }}</template>
      </el-table-column>
      <el-table-column label="座位數" min-width="100">
        <template #default="{ row }">{{ formatCount(row.seatCount) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="130">
        <template #default="{ row }">
          <el-button class="add-seat-map" link type="primary" @click.stop="openSeatMapDialog(row)">新增座位圖</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <div v-if="isEmpty">
          <p>還沒有場館，建立第一個</p>
          <el-button type="primary" @click="isVenueDialogOpen = true">建立場館</el-button>
        </div>
        <span v-else />
      </template>
    </el-table>

    <div v-if="selectedVenueId" class="seat-map-summary">
      <h2>座位圖<template v-if="selectedVenueName">（{{ selectedVenueName }}）</template></h2>
      <p class="venue-detail-id">場館 Id：{{ selectedVenueId }}</p>
      <el-alert v-if="venueDetailError" :title="venueDetailError" type="error" show-icon style="margin-bottom: 16px" />
      <el-table
        v-loading="venueDetailLoading"
        :data="selectedVenueSeatMaps"
        :empty-text="seatMapEmptyText"
        @expand-change="handleExpandSeatMap"
      >
        <el-table-column type="expand">
          <template #default="{ row }">
            <div v-if="seatMapDetails[row.id]?.loading">載入座位清單中…</div>
            <div v-else-if="seatMapDetails[row.id]?.error" :data-seat-map-id="row.id">
              <el-alert :title="seatMapDetails[row.id]?.error" type="error" :closable="false" show-icon />
              <el-button class="seat-map-retry" @click="(event: MouseEvent) => retrySeatMapDetail(event, row.id)">重試</el-button>
            </div>
            <div
              v-else-if="seatMapDetails[row.id]?.seats"
              class="seat-detail-list"
              role="group"
              aria-label="座位清單"
              tabindex="-1"
              :data-seat-map-id="row.id"
            >
              <span v-for="seat in seatMapDetails[row.id]?.seats" :key="seat.id" class="seat-chip">
                {{ seat.zoneCode }}-{{ seat.seatNumber }}{{ seat.rowLabel ? `（${seat.rowLabel} 排）` : '' }}
              </span>
            </div>
          </template>
        </el-table-column>
        <el-table-column prop="label" label="座位圖" />
        <el-table-column prop="id" label="座位圖 Id" />
        <el-table-column prop="seatCount" label="座位數" width="120" />
      </el-table>
    </div>

    <VenueCreateDialog
      v-model="isVenueDialogOpen"
      @venue-created="loadVenues"
      @completed="handleCompleted"
      @needs-refresh="reload"
    />
    <SeatMapCreateDialog
      v-model="isSeatMapDialogOpen"
      :venue="seatMapDialogVenue"
      @completed="handleCompleted"
      @needs-refresh="reload"
    />
  </div>
</template>

<style scoped>
.header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 0 16px;
}
.header-actions {
  display: flex;
  gap: 8px;
}
.header-actions .el-button + .el-button {
  margin-left: 0;
}
.seat-map-summary {
  margin: 24px 0;
}
.seat-detail-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 16px;
}
.seat-chip {
  padding: 2px 8px;
  border-radius: 4px;
  background: var(--el-fill-color-light);
  font-size: 14px;
}
.seat-map-retry {
  margin-top: 8px;
}
.venue-detail-id {
  color: var(--color-text-secondary);
  overflow-wrap: anywhere;
}
</style>
