<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import { onBeforeRouteLeave, useRoute, useRouter } from 'vue-router'
import type { RouteLocationNormalized } from 'vue-router'
import { ElMessage } from 'element-plus'
import type { ButtonInstance } from 'element-plus'
import { getEventById, getEventSeats, getTicketTypes } from '../../api/events'
import { placeOrder } from '../../api/orders'
import type { PlaceOrderSelection } from '../../api/orders'
import { getMyQueueStatus, joinQueue } from '../../api/queue'
import { getMyProfile } from '../../api/members'
import { ApiError } from '../../api/httpClient'
import { useAuthStore } from '../../stores/auth'
import { useAdmittedPageTitle } from '../../composables/useAdmittedPageTitle'
import { useQueueWaitingAnnouncement } from '../../composables/useQueueWaitingAnnouncement'
import { useCaptcha } from '../../composables/useCaptcha'
import { useRetryFocus } from '../../composables/useRetryFocus'
import { useQueueAdmission } from '../../composables/useQueueAdmission'
import type { EventSeat, EventSummary, QueueStatus, TicketType } from '../../types/apiResponses'
import type { SelectedSeat } from '../../types/ui'
import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'
import { isUnknownResult, toErrorMessage } from '../../utils/errors'
import { formatCurrency } from '../../utils/currency'
import { ORDER_HOLD_MINUTES } from '../../utils/orderHold'
import { SEAT_PREVIEW_LIMIT, buildInvalidSelectionMessage, findInvalidSelections } from '../../utils/invalidSelections'
import { SYSTEM_MAX_TICKETS_PER_ORDER } from '../../utils/orderLimits'
import { groupSeatsByZone } from '../../utils/seatZoneRows'
import type { SeatZone } from '../../utils/seatZoneRows'
import { getEffectiveSalesEndAtUtc, getSalesStatus } from '../../utils/salesWindow'
import type { SalesStatus } from '../../utils/salesWindow'
import QueueWaitingPanel from '../../components/QueueWaitingPanel.vue'
import SalesStatusTag from '../../components/SalesStatusTag.vue'

// 與後端 PurchaseQueueOptions.PollingIntervalSeconds 同數量級的起始值（design.md 決策 3）。
const QUEUE_POLL_INTERVAL_MS = 5000
const SALES_CLOCK_INTERVAL_MS = 1000

const route = useRoute()
const router = useRouter()
const authStore = useAuthStore()
const eventId = route.params.id as string

const event = ref<EventSummary | null>(null)
const isPosterLoadFailed = ref(false)
const seats = ref<EventSeat[]>([])
const ticketTypes = ref<TicketType[]>([])
const selectedSeats = ref<SelectedSeat[]>([])
const loading = ref(false)
const submitting = ref(false)
const errorMessage = ref('')
// 頂端錯誤由載入、排隊等情境共用，只有載入失敗才提供「重試」。
const isLoadFailed = ref(false)
// 選位、隨選與送出等購票操作的錯誤顯示在結帳列，買家不必捲回頂端才看得到；頁面層級錯誤（載入、
// 排隊）仍用 errorMessage 顯示在頂端（purchase-flow-ux design.md 決策 1）。
const actionErrorMessage = ref('')

// 熱門搶購模式排隊狀態（design.md 決策 6／buyer-web-ui spec）。
const queueStatus = ref<QueueStatus | null>(null)
const joiningQueue = ref(false)
let queuePollTimer: ReturnType<typeof setTimeout> | null = null
let pendingQueueStatusQuery: Promise<boolean> | null = null
// 加入排隊成功或結果不明的次數：在那之前送出的查詢失敗時，不代表現在的狀態查不到。
let joinAttemptSettledCount = 0
// 開始加入排隊的次數：加入一開始就移除先前的訊息，較晚失敗的重新查詢不可再帶回。
let joinAttemptStartedCount = 0
// 不放進 errorMessage：頁面頂端可能正顯示「結果不明」等買家還需要看到的訊息。
const isQueueStatusStale = ref(false)

// 加入排隊操作的驗證碼（captcha-verification design.md 決策 7、CAPTCHA-BW-QUEUE-001）。
const {
  token: captchaToken,
  imageBase64: captchaImageBase64,
  loadError: captchaLoadError,
  refresh: loadCaptcha,
} = useCaptcha()
const captchaAnswer = ref('')
// 卸載後才回來的請求不得再排程輪詢或送出後續請求，否則已卸載的頁面會一直打 API。
let isUnmounted = false

// 換發驗證碼的分支很多，統一在這裡擋掉離開本頁後才到的回應。
async function refreshCaptcha(): Promise<void> {
  if (isUnmounted) return
  await loadCaptcha()
}

// 實名引導（real-name-verification buyer-web-ui spec）。個人資料查詢結果只用來「提示」，不擋送出：
// 查詢失敗或過期時誤擋已登記者的代價，比讓後端回 RealNameRequired 再引導更高（design.md 決策 8）。
const isProfileKnownUnregistered = ref(false)
const isRealNameRejectedByServer = ref(false)
const realNameRegisterPath = `/me/real-name?redirect=/events/${eventId}`
// 後端拒絕時不再看活動旗標：公開活動列表有快取，旗標可能落後，以後端回應為準。
const showRealNameGuide = computed(
  () =>
    authStore.isAuthenticated &&
    (isRealNameRejectedByServer.value || (event.value?.isRealNameRequired === true && isProfileKnownUnregistered.value)),
)

function isRealNameRequiredError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.problem?.title === 'RealNameRequired'
}

async function loadRealNameStatus(): Promise<void> {
  try {
    const profile = await getMyProfile()
    isProfileKnownUnregistered.value = !profile.hasRegisteredRealName
  } catch {
    // 刻意不顯示錯誤、不改變任何狀態：查詢失敗時不顯示提示也不影響購票（BW-RN-EVENT-007），
    // 真正的把關在後端閘門，屆時以 RealNameRequired 回應顯示引導。
  }
}

// 販售狀態以每秒更新的本機時鐘驅動，切回前景立即重算：背景分頁的 timer 會被瀏覽器節流
// （event-sales-window-web-ui design.md 決策 2）。
const nowMs = ref(Date.now())
let salesClockTimer: number | null = null

function handleVisibilityChange(): void {
  if (document.visibilityState === 'visible') {
    nowMs.value = Date.now()
  }
}

// 停售不可逆，伺服器回 SalesClosed 後一律視為已停售；loadData() 不重置，否則偏慢的本機時鐘
// 會再推導為 Open，讓買家再撞一次 409（design.md 決策 4，與 isRealNameRejectedByServer 一致）。
const isSalesClosedByServer = ref(false)
const salesStatus = computed<SalesStatus | null>(() => {
  if (!event.value) return null
  if (isSalesClosedByServer.value) return 'Closed'
  return getSalesStatus(event.value, nowMs.value)
})

// 本頁曾推導為「尚未開賣」才在開賣後顯示「現在開放購票」，原位替換避免下方內容在開賣那一刻上移
// （design.md 決策 5）。只設不清：排隊等待期間也要保留，放行後重新顯示（BW-SALES-019）。
const hasSeenSalesNotOpen = ref(false)
watch(salesStatus, (status) => {
  if (status === 'NotOpen') hasSeenSalesNotOpen.value = true
})

const SALES_NOT_OPEN_MESSAGE = '尚未開賣，請於開賣時間後再試'
const SALES_CLOSED_MESSAGE = '本活動已停售'
const QUEUE_ADMISSION_REJECTED_MESSAGE = '排隊資格已逾時或尚未入場，請重新等待排隊'

function getSalesWindowErrorTitle(error: unknown): 'SalesNotOpen' | 'SalesClosed' | null {
  if (!(error instanceof ApiError) || error.status !== 409) return null
  const title = error.problem?.title
  return title === 'SalesNotOpen' || title === 'SalesClosed' ? title : null
}

function formatDateTime(isoString: string | null | undefined): string {
  return isoString ? formatDateTimeWithWeekday(isoString) : ''
}

// 一旦已經查詢過排隊狀態，以每次輪詢回應當下的 queueModeEnabled 為準（比活動列表當初讀到的
// isQueueModeEnabled 更新），才能正確反映「等待期間 Admin 關閉熱門搶購模式」（BW-TOGGLE-001）。
const isQueueModeActive = computed(() => queueStatus.value?.queueModeEnabled ?? event.value?.isQueueModeEnabled ?? false)
// 未登入時不呈現排隊機制，比照既有座位選位「未登入僅顯示登入提示」的既定行為；
// 排隊端點本身也要求已登入（見 buyer-web-ui spec BW-QUEUE-001 起始條件「已登入買家」）。
const showQueueWaiting = computed(
  () => authStore.isAuthenticated && queueStatus.value?.status === 'Waiting' && isQueueModeActive.value,
)
// 非販售中不顯示加入畫面，驗證碼也就不會在等開賣期間載入而逾時（design.md 決策 3）。
const showJoinPrompt = computed(
  () =>
    authStore.isAuthenticated &&
    isQueueModeActive.value &&
    (queueStatus.value === null || queueStatus.value.status === 'NotJoined' || queueStatus.value.status === 'Expired') &&
    salesStatus.value === 'Open',
)
const canPurchase = computed(
  () =>
    (!authStore.isAuthenticated || !isQueueModeActive.value || queueStatus.value?.status === 'Admitted') &&
    salesStatus.value === 'Open',
)
// 入場資格倒數（countdown-hints）：不適用的情況一律視為沒有到期時間，倒數與到期查詢就都不會發生。
const admissionExpiresAtUtc = computed(() =>
  authStore.isAuthenticated && isQueueModeActive.value && queueStatus.value?.status === 'Admitted' && salesStatus.value === 'Open'
    ? (queueStatus.value.admissionExpiresAtUtc ?? null)
    : null,
)
const isAdmissionShown = computed(() => admissionExpiresAtUtc.value !== null)
const { remainingText: admissionRemainingText, isElapsed: isAdmissionElapsed } = useQueueAdmission({
  getExpiresAtUtc: () => admissionExpiresAtUtc.value,
  // 重新載入本身會查排隊狀態，同時發出的查詢會併入同一次，白白用掉僅有的一次。
  isBusy: () => submitting.value || loading.value,
  refetchStatus: async () => {
    await refreshQueueStatus()
  },
})
useAdmittedPageTitle(() => queueStatus.value?.status ?? null, () => isAdmissionShown.value)
const queueStaleNotice = computed(() =>
  showQueueWaiting.value && isQueueStatusStale.value
    ? '暫時無法更新排隊狀態，畫面上的人數可能不是最新；系統會自動重試，不需要重新整理。'
    : '',
)
const queueAnnouncement = useQueueWaitingAnnouncement(() => queueStatus.value, () => showQueueWaiting.value)
// 停留期間資格由已入場變為逾時才為 true；初次載入就是 Expired 的買家只看到加入排隊畫面。
const hasAdmissionExpiredDuringStay = ref(false)
// 下單成功會用掉入場資格，之後查到的 Expired 是更早的紀錄，不是這次的資格到期。
let isAdmissionUsedByOrder = false
// 結果不明且重新載入也失敗時，之後按「重試」仍要沿用結果不明的訊息，不能改說「已無法購買」。
let isOrderResultUnknown = false
// 移除只發生一次，之後的「重試」不會再得知；記住它，重新顯示提醒時才不會遺漏說明。
let hasRemovedByUnknownOrder = false
// 買家已關閉這筆訂單的提醒；之後的載入結果不能讓它再出現，除非又有選擇被移除而需要說明。
let isUnknownReminderDismissed = false
// 已有結果（成立、不明或資格不足被拒）的訂單次數：在那之前送出的排隊查詢，回應 Admitted 或失敗都不能採信。
let settledOrderCount = 0
// 加入排隊的請求最長 90 秒，期間可能已送出下一筆訂單；較早的加入結果不能解除較晚那筆的提醒。
let submittedOrderCount = 0
let submittedOrderCountAtJoin = 0
let isConfirmingUnknownJoin = false
const admissionPromptText = computed(() => {
  if (isAdmissionShown.value) {
    return isAdmissionElapsed.value ? '入場時間已到，請盡快送出訂單' : '輪到你了，請在時間內選位並送出訂單'
  }
  return showJoinPrompt.value && hasAdmissionExpiredDuringStay.value ? '入場資格已到期，請重新加入排隊' : ''
})
// 未登入者不套用視覺停用：點選仍須能觸發導向登入頁（design.md 決策 3「未登入者」）。
const isSalesLocked = computed(() => authStore.isAuthenticated && salesStatus.value !== 'Open')

const salesPromptKind = computed<'NotOpen' | 'OpenedDuringStay' | 'Closed' | null>(() => {
  if (showQueueWaiting.value || salesStatus.value === null) return null
  if (salesStatus.value === 'Closed') return 'Closed'
  if (salesStatus.value === 'NotOpen') return 'NotOpen'
  return hasSeenSalesNotOpen.value ? 'OpenedDuringStay' : null
})
const salesPromptType = computed(() => (salesPromptKind.value === 'OpenedDuringStay' ? 'success' : 'info'))
const salesPromptTitle = computed(() => {
  switch (salesPromptKind.value) {
    case 'NotOpen':
      return `尚未開賣，將於 ${formatDateTime(event.value?.salesStartAtUtc)} 開放購票`
    case 'OpenedDuringStay':
      return '現在開放購票'
    case 'Closed':
      return SALES_CLOSED_MESSAGE
    default:
      return ''
  }
})

// 進入「尚未加入排隊」畫面時才載入驗證碼，避免不需要排隊的活動也白白呼叫 GET /api/captcha。
watch(
  showJoinPrompt,
  (visible) => {
    if (visible && !captchaToken.value && !captchaLoadError.value) {
      void refreshCaptcha()
    }
  },
  { immediate: true },
)

// 只納入座位制票種：純計數票種的 zoneCode 是自由顯示名稱，可能剛好跟某個座位分區同名，
// 若也放進這個 Map 可能覆寫掉真正的座位分區對照，導致座位選購組出「RequiresSeat = false
// 卻帶 EventSeatId」的無效項目、被後端拒絕。
const ticketTypeByZone = computed(() => {
  const map = new Map<string, TicketType>()
  for (const ticketType of ticketTypes.value) {
    if (!ticketType.requiresSeat) continue
    map.set(ticketType.zoneCode, ticketType)
  }
  return map
})

// 純計數票種（不綁座位）走獨立的「計數購票」區塊，座位網格與區域隨選只處理座位制票種。
const countTicketTypes = computed(() => ticketTypes.value.filter((t) => !t.requiresSeat))

// 每個純計數票種各自的購買數量輸入值；0 代表不購買，送出訂單時過濾掉（見 design.md 決策 1）。
const countQuantities = reactive<Record<string, number>>({})
const countTotal = computed(() => Object.values(countQuantities).reduce((sum, n) => sum + (n || 0), 0))

// 座位數量可能到幾百個，用 Set 做 O(1) 查找，不要對每個座位都去掃一次 selectedSeats 陣列
// （原本用 .some() 掃陣列，500 個座位 x 每次選位都要重算，畫面會明顯卡頓，實測抓到才發現）。
const selectedSeatIds = computed(() => new Set(selectedSeats.value.map((s) => s.eventSeatId)))

function isSelected(seat: EventSeat): boolean {
  return selectedSeatIds.value.has(seat.eventSeatId)
}

const SEAT_STATUS_LABELS: Record<string, string> = { Available: '可選', Sold: '已售出', Held: '保留中' }

// 狀態用文字表達，不只靠顏色，螢幕閱讀器與色覺辨識困難者才分得出來（design.md 決策 4）。
function getSeatLabel(seat: EventSeat): string {
  const statusLabel = isSelected(seat) ? '已選' : (SEAT_STATUS_LABELS[seat.status] ?? '不可選')
  const position = seat.rowLabel ? ` ${seat.rowLabel} 排` : ''
  return `${seat.zoneCode} 區${position} ${seat.seatNumber} 號，${statusLabel}`
}

// 每個分區只有一個 Tab 停留點，避免幾百個座位逐一 Tab；分區內改用方向鍵移動（design.md 決策 5）。
const focusedSeatIdByZone = reactive<Record<string, string>>({})

// 記錄的座位重新載入後可能已不可選，此時退回第一個可選座位；整區都不可選時沒有停留點。
function getTabStopSeatId(zoneCode: string, zoneSeats: EventSeat[]): string | null {
  const recordedId = focusedSeatIdByZone[zoneCode]
  const recorded = zoneSeats.find((seat) => seat.eventSeatId === recordedId && seat.status === 'Available')
  return recorded?.eventSeatId ?? zoneSeats.find((seat) => seat.status === 'Available')?.eventSeatId ?? null
}

// 每個分區算一次，不在模板對每個座位各算一次（幾百個座位時會變成平方次的掃描）。
const tabStopSeatIdByZone = computed(
  () => new Map(seatZones.value.map((zone) => [zone.zoneCode, getTabStopSeatId(zone.zoneCode, zone.seats)])),
)

function handleSeatFocus(seat: EventSeat): void {
  if (seat.status === 'Available') focusedSeatIdByZone[seat.zoneCode] = seat.eventSeatId
}

function handleSeatGridKeydown(keyboardEvent: KeyboardEvent, zoneSeats: EventSeat[]): void {
  if (keyboardEvent.altKey || keyboardEvent.ctrlKey || keyboardEvent.metaKey) return
  const availableSeats = zoneSeats.filter((seat) => seat.status === 'Available')
  if (availableSeats.length === 0) return

  const currentId = (keyboardEvent.target as HTMLElement).dataset.seatId
  const currentIndex = availableSeats.findIndex((seat) => seat.eventSeatId === currentId)
  // 滑鼠點不可選座位時焦點會停在該席，此時沒有「目前位置」可以推算方向，不攔截按鍵，否則會跳到分區第一個可選座位。
  if (currentIndex === -1) return
  const lastIndex = availableSeats.length - 1
  let targetIndex: number
  switch (keyboardEvent.key) {
    case 'ArrowRight':
    case 'ArrowDown':
      targetIndex = Math.min(currentIndex + 1, lastIndex)
      break
    case 'ArrowLeft':
    case 'ArrowUp':
      targetIndex = Math.max(currentIndex - 1, 0)
      break
    case 'Home':
      targetIndex = 0
      break
    case 'End':
      targetIndex = lastIndex
      break
    default:
      return
  }
  keyboardEvent.preventDefault()

  const targetId = availableSeats[targetIndex].eventSeatId
  const container = keyboardEvent.currentTarget as HTMLElement
  const targetButton = [...container.querySelectorAll<HTMLElement>('[data-seat-id]')].find(
    (element) => element.dataset.seatId === targetId,
  )
  if (!targetButton) return
  targetButton.focus({ preventScroll: true })
  scrollSeatAboveCheckoutBar(targetButton)
}

const SEAT_SCROLL_GAP_PX = 8
const EMPTY_QUICK_PICK_COUNT_MESSAGE = '請先填寫自動選位的張數'

// 結帳列的座位清單會換行，高度隨分區名稱與張數改變，須在捲動當下量測，否則座位會被 sticky 結帳列擋住。
function scrollSeatAboveCheckoutBar(seatButton: HTMLElement): void {
  const checkoutBarHeight = checkoutBarRef.value?.offsetHeight ?? 0
  seatButton.style.scrollMarginBottom = `${checkoutBarHeight + SEAT_SCROLL_GAP_PX}px`
  seatButton.scrollIntoView({ block: 'nearest' })
  // 留著會蓋過樣式表的 scroll-margin-bottom，結帳列之後變高時，Tab 回到該座位會被擋住。
  seatButton.style.scrollMarginBottom = ''
}

// Tab 進入座位時由瀏覽器自行捲動，程式沒有量測的時機，因此結帳列尺寸一改變就把高度寫成樣式表可讀的變數。
// 用 offsetHeight 而非 contentRect：後者不含內距與框線，預留空間會不足。
const checkoutBarObserver =
  typeof ResizeObserver === 'undefined'
    ? null
    : new ResizeObserver(() => {
        const checkoutBar = checkoutBarRef.value
        if (!checkoutBar) return
        purchaseColumnRef.value?.style.setProperty('--seat-scroll-margin', `${checkoutBar.offsetHeight + SEAT_SCROLL_GAP_PX}px`)
      })

const seatZones = computed(() => groupSeatsByZone(seats.value))

// 只記錄買家切換過或自動選位展開過的分區，其餘依分區數決定；重新載入座位時不清除，避免展開狀態被重設。
const zoneExpansionOverrides = reactive(new Map<string, boolean>())

function isZoneExpanded(zoneCode: string): boolean {
  return zoneExpansionOverrides.get(zoneCode) ?? seatZones.value.length === 1
}

function toggleZone(zoneCode: string): void {
  zoneExpansionOverrides.set(zoneCode, !isZoneExpanded(zoneCode))
}

const selectedCountByZone = computed(() => {
  const counts = new Map<string, number>()
  for (const { zoneCode } of selectedSeats.value) {
    counts.set(zoneCode, (counts.get(zoneCode) ?? 0) + 1)
  }
  return counts
})

function getZoneTitle({ zoneCode, availableCount }: SeatZone): string {
  const ticketType = ticketTypeByZone.value.get(zoneCode)
  if (!ticketType) return `${zoneCode} 區 · 尚未設定票種`
  const availability = availableCount > 0 ? `剩 ${availableCount} 位` : '已無可選座位'
  return `${zoneCode} 區 · ${formatCurrency(ticketType.price)} · ${availability}`
}

// 有效限購張數：活動限購（Admin 建立活動時設定，選填）與系統上限取較小值，未設定時為系統上限；本規則生效前
// 建立、限購值大於系統上限的活動同樣以系統上限計（frontend-order-limit-hints design.md 決策 1）。後端 OrderService.PlaceOrderAsync
// 也會擋一次（見 design.md），這裡只是提前給使用者清楚的提示，不是唯一的把關點。
// 座位選購與計數購買共用同一份剩餘額度（design.md 決策 3），任一方消耗額度後另一方的可選/可輸入上限立即跟著變動。
const maxTicketsPerOrder = computed(() =>
  Math.min(event.value?.maxTicketsPerOrder ?? SYSTEM_MAX_TICKETS_PER_ORDER, SYSTEM_MAX_TICKETS_PER_ORDER),
)
const remainingCapacity = computed(() =>
  maxTicketsPerOrder.value - selectedSeats.value.length - countTotal.value,
)

// 限制型輸入（design.md 決策 6）：計算結果直接當作 el-input-number 的 max，元件本身擋掉超額輸入，
// 不需要另外顯示「超過上限」的錯誤訊息。availableQuantity 為 null 屬不應發生的資料異常（task 3.9），
// 直接回傳 0 讓輸入框鎖住，不讓 null 參與 Math.min 運算。
function countMaxFor(ticketType: TicketType): number {
  if (ticketType.availableQuantity === null) return 0
  const ownValue = countQuantities[ticketType.id] ?? 0
  return Math.max(0, Math.min(ticketType.availableQuantity, remainingCapacity.value + ownValue))
}

// 未登入時調整計數數量比照既有選位規則，互動當下立即攔截導向登入頁，不套用該次變更
// （design.md 決策 7）；因為攔截發生在寫入 countQuantities 之前，沒有暫存值需要還原。
function handleCountChange(ticketType: TicketType, rawValue: number | undefined): void {
  if (!authStore.isAuthenticated) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (!canPurchase.value) return
  countQuantities[ticketType.id] = rawValue ?? 0
}

// 點座位、自動選位、下一步、確認訂單四處共用同一句：已選的不一定是座位，也可能是計數票。
function buildOrderLimitMessage(): string {
  return `這個活動每筆訂單最多購買 ${maxTicketsPerOrder.value} 張，請調整已選座位或購買數量`
}

// 只有這幾種前端檢查產生的錯誤會在原因消失時自動清除。兩種限購錯誤文字相同，須另記來源。
type AutoClearableKind = 'limit' | 'quickPickLimit' | 'emptyCount'
let autoClearableError: { kind: AutoClearableKind; message: string; countAtError: number | null } | null = null

function showAutoClearableError(kind: AutoClearableKind, message: string): void {
  autoClearableError = { kind, message, countAtError: quickPickCount.value }
  actionErrorMessage.value = message
}

function clearAutoClearableError(): void {
  // 畫面上已換成別的訊息（例如下單失敗）時不能清掉它。
  if (actionErrorMessage.value === autoClearableError?.message) actionErrorMessage.value = ''
  autoClearableError = null
}

function buildSelection(seat: EventSeat): SelectedSeat | null {
  const ticketType = ticketTypeByZone.value.get(seat.zoneCode)
  if (!ticketType) {
    actionErrorMessage.value = `分區 ${seat.zoneCode} 尚未設定票種，無法選購`
    return null
  }
  return {
    eventSeatId: seat.eventSeatId,
    zoneCode: seat.zoneCode,
    seatNumber: seat.seatNumber,
    ticketTypeId: ticketType.id,
    price: ticketType.price,
  }
}

function toggleSeat(seat: EventSeat): void {
  // 選位本身就是購票行為的第一步，未登入直接導去登入頁，登入後導回同一頁（見設計文件 buyer-web-ui spec）。
  if (!authStore.isAuthenticated) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (!canPurchase.value) return
  if (seat.status !== 'Available') return
  focusedSeatIdByZone[seat.zoneCode] = seat.eventSeatId

  if (isSelected(seat)) {
    selectedSeats.value = selectedSeats.value.filter((s) => s.eventSeatId !== seat.eventSeatId)
    return
  }

  if (remainingCapacity.value <= 0) {
    showAutoClearableError('limit', buildOrderLimitMessage())
    return
  }

  const selection = buildSelection(seat)
  if (!selection) return

  selectedSeats.value = [...selectedSeats.value, selection]
}

const totalPrice = computed(
  () =>
    selectedSeats.value.reduce((sum, s) => sum + s.price, 0) +
    countTicketTypes.value.reduce((sum, t) => sum + (countQuantities[t.id] ?? 0) * t.price, 0),
)

const hasSelections = computed(() => selectedSeats.value.length > 0 || countTotal.value > 0)

// 確認步驟以 `step=confirm` query 表示，與選位步驟同一頁、共用已選內容（order-confirmation-page design.md 決策 1）。
// 只與字串 'confirm' 比對，其他值一律視為選位步驟。
const isConfirmStepRequested = computed(() => route.query.step === 'confirm')
const canShowConfirmStep = computed(() => authStore.isAuthenticated && canPurchase.value && hasSelections.value)
const showConfirmStep = computed(() => isConfirmStepRequested.value && canShowConfirmStep.value)
const confirmCountTicketTypes = computed(() => countTicketTypes.value.filter((t) => (countQuantities[t.id] ?? 0) > 0))
const isNoticeAgreed = ref(false)
const confirmHeadingRef = ref<HTMLElement | null>(null)
const purchaseColumnRef = ref<HTMLElement | null>(null)
const purchaseHeadingRef = ref<HTMLElement | null>(null)

// 不用 #錨點連結：hash 改變會觸發路由導覽，路由的捲動規則會把頁面捲回頁首。
function scrollToPurchaseColumn(): void {
  purchaseHeadingRef.value?.scrollIntoView({ block: 'start' })
  purchaseHeadingRef.value?.focus({ preventScroll: true })
}
const checkoutBarRef = ref<HTMLElement | null>(null)
// 進入確認步驟等情況會移除結帳列，重新出現時是新的元素，須改觀察新的。
watch(
  checkoutBarRef,
  (checkoutBar) => {
    checkoutBarObserver?.disconnect()
    if (checkoutBar) checkoutBarObserver?.observe(checkoutBar)
  },
  { flush: 'post' },
)
const nextStepButtonRef = ref<ButtonInstance | null>(null)
// 錯誤導致的退回不移動焦點，由 role="alert" 公告訊息（design.md 決策 7）；只有買家自己返回時才把焦點交回「下一步」。
let isReturningByError = false
// 離開導覽一開始就視為已離頁，不等卸載：換頁尚未完成時回來的下單回應也不能把買家拉到訂單明細或登入頁。
let hasLeftPage = false
let latestLeavingTarget: RouteLocationNormalized | null = null
// 離頁途中訂單已成立：座位與票種餘量已變，離頁若失敗、買家留在本頁，須重新載入。
let isReloadNeededAfterFailedLeave = false
// 離頁途中被略過的錯誤退回（例如 403 RealNameRequired）：確認步驟仍可顯示，只靠 canShowConfirmStep 判斷不到。
let isReturnToSelectionNeededAfterFailedLeave = false
onBeforeRouteLeave((to) => {
  hasLeftPage = true
  latestLeavingTarget = to
})
// 最近一次離開導覽失敗（目標頁載入失敗、被守衛取消）時買家仍在本頁，要恢復成未離頁；
// 否則確認訂單成功後不導頁、按鈕還能再按，計數票會重複下單。
// 只認最近一次的目標：連點連結時前一個導覽會被後一個取代而回報失敗，此時買家仍在離開途中。
function restoreIfLatestLeavingFailed(to: RouteLocationNormalized): void {
  if (to !== latestLeavingTarget) return
  hasLeftPage = false
  latestLeavingTarget = null
  void resyncAfterFailedLeave()
}
// 重新同步結束後要補回的「結果不明」訊息；載入開始時會清掉頂端訊息，所以另外記住。
let latestUnknownMessageAtTop = ''

// 離頁途中退回選位會被略過（避免取消買家的導覽）；離頁失敗、買家仍在本頁時補做，
// 否則網址留著 step=confirm，計數票等內容一旦再選就直接跳進確認步驟、甚至能重複下單。
async function resyncAfterFailedLeave(): Promise<void> {
  if (isReturnToSelectionNeededAfterFailedLeave || !canShowConfirmStep.value) {
    isReturnToSelectionNeededAfterFailedLeave = false
    await returnToSelectionStep()
  }
  if (!isReloadNeededAfterFailedLeave) return
  isReloadNeededAfterFailedLeave = false
  if (errorMessage.value.includes(ORDER_RESULT_UNKNOWN_MESSAGE)) latestUnknownMessageAtTop = errorMessage.value
  // 重新同步途中結帳列消失時，「結果不明」才移到頂端；之後的載入或排隊查詢失敗會把它蓋掉。
  const stopTrackingMessage = watch(
    errorMessage,
    (message) => {
      if (message.includes(ORDER_RESULT_UNKNOWN_MESSAGE)) latestUnknownMessageAtTop = message
    },
    { flush: 'sync' },
  )
  await loadData()
  stopTrackingMessage()
  restoreUnknownOrderMessage(latestUnknownMessageAtTop)
  latestUnknownMessageAtTop = ''
}

function dismissPageError(): void {
  // 買家在重新同步期間關閉的「結果不明」不再補回；關閉其他訊息不影響它。
  if (errorMessage.value.includes(ORDER_RESULT_UNKNOWN_MESSAGE)) {
    latestUnknownMessageAtTop = ''
    isUnknownReminderDismissed = true
  }
  errorMessage.value = ''
}

// 載入開始時會清掉頂端訊息，「結果不明」須在載入後補回。期間已重新加入排隊或另下了訂單者，這則訊息已不成立。
function restoreUnknownOrderMessage(messageBeforeLoad: string): void {
  if (!isOrderResultUnknown || !messageBeforeLoad.includes(ORDER_RESULT_UNKNOWN_MESSAGE)) return

  const message = messageBeforeLoad.includes(REMOVED_BY_UNKNOWN_ORDER_NOTE)
    ? `${ORDER_RESULT_UNKNOWN_MESSAGE}${REMOVED_BY_UNKNOWN_ORDER_NOTE}`
    : ORDER_RESULT_UNKNOWN_MESSAGE
  if (errorMessage.value.includes(message)) {
    if (!hasCheckoutArea.value) return
    errorMessage.value = errorMessage.value.replace(message, '').trim()
  }
  // 期間頂端出現的其他錯誤要一起保留，不能被這則覆蓋。
  if (!hasCheckoutArea.value && errorMessage.value !== '') {
    errorMessage.value = `${errorMessage.value} ${message}`
  } else {
    showCheckoutMessage(message)
  }
}
const removeAfterEachHook = router.afterEach((to, _from, failure) => {
  if (failure) restoreIfLatestLeavingFailed(to)
})
const removeErrorHook = router.onError((_error, to) => {
  restoreIfLatestLeavingFailed(to)
})
let stopPendingNextStepFocus: (() => void) | null = null

// 網址帶 step=confirm 但條件不成立（直接開啟、停留期間停售、內容被清空）時移除 step，不留下無法顯示的紀錄。
watch(
  [isConfirmStepRequested, canShowConfirmStep],
  ([isRequested, canShow]) => {
    if (isRequested && !canShow) void returnToSelectionStep()
  },
  { immediate: true },
)

watch(
  showConfirmStep,
  (isShown) => {
    if (isShown) {
      // 送出中上一頁又下一頁回到確認步驟時，取消先前等送出結束才移焦點的動作，避免之後錯誤退回時搶走焦點。
      stopPendingNextStepFocus?.()
      stopPendingNextStepFocus = null
      confirmHeadingRef.value?.focus()
      return
    }
    // 每次進入都要重新勾選：返回改選後內容可能已變，不能沿用上一次的同意（design.md 決策 2）。
    isNoticeAgreed.value = false
    if (!isReturningByError && canShowConfirmStep.value) focusNextStepButtonWhenEnabled()
    isReturningByError = false
  },
  { flush: 'post' },
)

// 送出中按上一頁回到選位時，「下一步」仍是 loading（disabled）無法取得焦點，要等送出結束、按鈕重新可用才移過去。
function focusNextStepButtonWhenEnabled(): void {
  if (!submitting.value) {
    nextStepButtonRef.value?.ref?.focus()
    return
  }
  stopPendingNextStepFocus?.()
  const stop = watch(
    submitting,
    (isSubmitting) => {
      if (isSubmitting) return
      stop()
      stopPendingNextStepFocus = null
      nextStepButtonRef.value?.ref?.focus()
    },
    { flush: 'post' },
  )
  stopPendingNextStepFocus = stop
}

// 一律用 replace：錯誤退回不依賴瀏覽紀錄，也不會讓上一頁回到已失效的確認步驟。
async function returnToSelectionStep(): Promise<void> {
  if (hasLeftPage) {
    isReturnToSelectionNeededAfterFailedLeave = true
    return
  }
  if (!isConfirmStepRequested.value) return
  if (showConfirmStep.value) isReturningByError = true
  const query = { ...route.query }
  delete query.step
  await router.replace({ query })
}

// 結帳列依選取順序列出前幾個座位，太多時只顯示總數，避免結帳列高到擋住座位（design.md 決策 2）。
const checkoutSeatPreview = computed(() =>
  selectedSeats.value
    .slice(0, SEAT_PREVIEW_LIMIT)
    .map((s) => `${s.zoneCode}-${s.seatNumber}`)
    .join('、'),
)

// 區域隨選：買家不用一個一個手動點座位，選分區＋張數，系統隨機從符合條件的 Available
// 座位中抽出補滿（受每筆訂單限購張數與可售座位數雙重限制）。抽中後只填入已選清單、不直接下單：
// 買家送出前必須先看到抽中哪些座位，才能取消不要的再送出（purchase-flow-ux U11、design.md 決策 3）。
const ALL_ZONES = '__ALL__'
const quickPickZone = ref(ALL_ZONES)
const quickPickCount = ref<number | null>(1)
const isOrderLimitReached = computed(() => remainingCapacity.value <= 0)
// 額度用完時顯示 0 並停用，但不寫回 quickPickCount，買家取消座位後才能恢復原本填的張數。
// 上下限須一起降為 0：el-input-number 掛載時若 max 小於 min 會拋例外，使整個選位區無法顯示。
const quickPickInputBounds = computed(() =>
  isOrderLimitReached.value
    ? { min: 0, max: 0 }
    : // 剩餘額度降到已填張數以下時不縮減已填的值：el-input-number 會把超過 max 的值夾小並寫回。
      { min: 1, max: Math.max(remainingCapacity.value, quickPickCount.value ?? 0) },
)

// el-input-number 只在掛載時寫入 aria-valuemax，之後上限改變不會更新；重新掛載會讓輸入中的焦點遺失，改為直接寫到內層 input。
function writeAriaValueMax(element: HTMLElement, { value }: { value: number }): void {
  element.querySelector('input')?.setAttribute('aria-valuemax', String(value))
}
const vAriaValueMax = { mounted: writeAriaValueMax, updated: writeAriaValueMax }

function handleQuickPickCountChange(value: number | null | undefined): void {
  quickPickCount.value = value == null ? null : Math.min(value, remainingCapacity.value)
}

// 額度增加後仍超量（例如 4 張降為 3 張、限購 2 張）時原因還在，不清除。
watch(remainingCapacity, (capacity, previousCapacity) => {
  if (autoClearableError?.kind === 'emptyCount') return
  if (capacity > previousCapacity && capacity >= 0) clearAutoClearableError()
})

watch(quickPickCount, (count) => {
  if (count === null || !autoClearableError) return
  const { kind, countAtError } = autoClearableError
  if (kind === 'emptyCount' || (kind === 'quickPickLimit' && count !== countAtError)) clearAutoClearableError()
})

// 只列出「有座位制票種對應」的分區：座位是依座位圖建立的，票種是 Admin 另外設定的，
// 兩者不保證同步——某分區可能還沒有對應的 RequiresSeat = true 票種。若把這種分區也
// 放進選項/候選池，buildSelection() 會回傳 null，抽到這種座位就會讓實際下單張數少於
// 買家要求的張數，重新引入「要求數量與實際下單數量不一致」的問題。
const zoneOptions = computed(() =>
  seatZones.value.map((zone) => zone.zoneCode).filter((zoneCode) => ticketTypeByZone.value.has(zoneCode)),
)

function shuffle<T>(items: T[]): T[] {
  const result = [...items]
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[result[i], result[j]] = [result[j], result[i]]
  }
  return result
}

function handleQuickPick(): void {
  if (!authStore.isAuthenticated) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }
  if (!canPurchase.value) return
  const requestedCount = quickPickCount.value ?? 0
  errorMessage.value = ''
  actionErrorMessage.value = ''
  // 額度已滿時不看張數，一律走下方的限購錯誤。
  if (requestedCount <= 0 && !isOrderLimitReached.value) {
    showAutoClearableError('emptyCount', EMPTY_QUICK_PICK_COUNT_MESSAGE)
    return
  }
  const candidates = seats.value.filter(
    (seat) =>
      seat.status === 'Available' &&
      !isSelected(seat) &&
      ticketTypeByZone.value.has(seat.zoneCode) &&
      (quickPickZone.value === ALL_ZONES || seat.zoneCode === quickPickZone.value),
  )
  // 張數不足時 MUST 顯示錯誤、不加入任何座位、不呼叫下單 API——不能用 Math.min() 靜默縮減成
  // 實際可抽的數量直接送出，那樣送出的訂單張數會跟買家要求的不一致（spec Scenario「區域隨選
  // 張數超過可售座位或限購剩餘額度」）。
  if (isOrderLimitReached.value || requestedCount > remainingCapacity.value) {
    showAutoClearableError('quickPickLimit', buildOrderLimitMessage())
    return
  }
  if (requestedCount > candidates.length) {
    actionErrorMessage.value =
      quickPickZone.value === ALL_ZONES ? '目前沒有足夠的可售座位' : `${quickPickZone.value} 區沒有足夠的可售座位`
    return
  }

  const picked: SelectedSeat[] = []
  for (const seat of shuffle(candidates)) {
    if (picked.length >= requestedCount) break
    const selection = buildSelection(seat)
    if (selection) picked.push(selection)
  }
  selectedSeats.value = [...selectedSeats.value, ...picked]
  for (const { zoneCode } of picked) zoneExpansionOverrides.set(zoneCode, true)
  void scrollToFirstSeat(picked)
}

// 抽中的座位可能分散各區，只捲到畫面順序最前面的一席，其餘由結帳列列出；焦點留在「自動選位」按鈕上。
async function scrollToFirstSeat(selections: SelectedSeat[]): Promise<void> {
  // 等結帳列更新高度、收合的分區展開後再捲動，否則位置會依舊版面計算，收合中的座位也無法捲到。
  await nextTick()
  const seatIds = new Set(selections.map((selection) => selection.eventSeatId))
  const seatButtons = purchaseColumnRef.value?.querySelectorAll<HTMLElement>('[data-seat-id]') ?? []
  const firstButton = [...seatButtons].find((element) => seatIds.has(element.dataset.seatId ?? ''))
  if (firstButton) scrollSeatAboveCheckoutBar(firstButton)
}

// 頂端訊息是否來自排隊狀態查詢失敗。不比對文字：沒有 detail 的閘道錯誤，查詢失敗與載入失敗的文字相同。
let isShowingQueueQueryError = false
// 頂端可能同時有其他訊息，移除時只能拿掉查詢失敗的那一段。
let queueQueryErrorText = ''

// 「未收到下單結果」是買家重新下單前唯一的提醒；頂端仍顯示它時回傳原句（含移除說明），買家關閉後不再帶回。
function findRetainedUnknownMessage(): string {
  if (!isOrderResultUnknown || !errorMessage.value.includes(ORDER_RESULT_UNKNOWN_MESSAGE)) return ''
  return errorMessage.value.includes(REMOVED_BY_UNKNOWN_ORDER_NOTE)
    ? `${ORDER_RESULT_UNKNOWN_MESSAGE}${REMOVED_BY_UNKNOWN_ORDER_NOTE}`
    : ORDER_RESULT_UNKNOWN_MESSAGE
}

function showPageError(message: string): void {
  const retained = findRetainedUnknownMessage()
  errorMessage.value =
    retained && !message.includes(ORDER_RESULT_UNKNOWN_MESSAGE) ? `${message} ${retained}` : message
  isLoadFailed.value = false
  isShowingQueueQueryError = false
}

// 查詢或加入排隊成功後，先前查詢失敗的訊息已不適用；與它並列的訊息另有解除條件，須留下。
function clearQueueQueryError(): void {
  if (!isShowingQueueQueryError) return
  errorMessage.value = errorMessage.value.replace(queueQueryErrorText, '').trim()
  isShowingQueueQueryError = false
}

// 確認已加入排隊後，下單結果不明的狀態解除，提醒一併移除（加入期間已入場時會在結帳列）。
// 加入期間「重試」又失敗時，載入失敗與加入無關，須留下，否則買家無法重新載入。
function resolveUnknownOrderByJoining(): void {
  if (submittedOrderCount !== submittedOrderCountAtJoin) return
  const retained = findRetainedUnknownMessage()
  if (retained !== '') errorMessage.value = isLoadFailed.value ? errorMessage.value.replace(retained, '').trim() : ''
  if (actionErrorMessage.value.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE)) actionErrorMessage.value = ''
  isOrderResultUnknown = false
}

// 加入排隊的結果不明時，查得已加入或活動已不需排隊即視同確認。
function resolveUnknownOrderIfJoined(status: QueueStatus | null): void {
  if (!status) return
  if (!status.queueModeEnabled || status.status === 'Waiting' || status.status === 'Admitted') resolveUnknownOrderByJoining()
}

function stopQueuePolling(): void {
  if (queuePollTimer !== null) {
    clearTimeout(queuePollTimer)
    queuePollTimer = null
  }
}

// 改用遞迴 setTimeout（而非 setInterval）：下一次輪詢一律排在「上一次請求完成之後」才安排，避免
// 請求耗時超過輪詢間隔時多個請求重疊送出、回應順序顛倒導致較舊的 Waiting 回應覆蓋較新的 Admitted
// 回應、誤將已結束的輪詢重新啟動。
function startQueuePolling(): void {
  // 進行中的查詢可能在登入失效後才回來，不能再排下一次。
  if (isUnmounted || !authStore.isAuthenticated || queuePollTimer !== null) return
  queuePollTimer = setTimeout(() => {
    queuePollTimer = null
    void refreshQueueStatus()
  }, QUEUE_POLL_INTERVAL_MS)
}

// 登入失效時已排定的查詢一併取消，否則仍會送出一次。
watch(
  () => authStore.isAuthenticated,
  (isAuthenticated) => {
    if (!isAuthenticated) stopQueuePolling()
  },
)

// 查詢排隊狀態並依回應決定是否輪詢：queueModeEnabled 為 false（Admin 於等待期間關閉）或狀態轉為
// Admitted 時 SHALL 停止輪詢、關閉排隊等待畫面（BW-TOGGLE-001／BW-QUEUE-003）；仍為 Waiting 才輪詢。
// pendingQueueStatusQuery 防止呼叫端（例如 handleJoinQueue）與排程中的輪詢同時觸發重疊請求。
// 回傳 false 代表查詢失敗且畫面未處理。已有查詢進行中時回傳同一個結果：呼叫端要等它結束，才能解除載入中與送出鎖。
async function refreshQueueStatus(isAfterJoining = false): Promise<boolean> {
  if (pendingQueueStatusQuery !== null) return pendingQueueStatusQuery
  pendingQueueStatusQuery = queryQueueStatus(isAfterJoining)
  try {
    return await pendingQueueStatusQuery
  } finally {
    pendingQueueStatusQuery = null
  }
}

// 加入之前送出的查詢可能回報「尚未加入」，要等它結束後另外查一次。
async function refreshQueueStatusAfterJoining(isJoinConfirmed: boolean): Promise<boolean> {
  joinAttemptSettledCount++
  await pendingQueueStatusQuery
  if (isUnmounted || !authStore.isAuthenticated) return true
  return refreshQueueStatus(isJoinConfirmed)
}

// 重查沿用第一次查詢的 sentJoinCount：它與第一次查詢一樣，之後還有加入後的查詢，失敗時不需要顯示。
async function queryQueueStatus(isAfterJoining: boolean, sentJoinCount = joinAttemptSettledCount): Promise<boolean> {
  const sentOrderCount = settledOrderCount
  // 下單有結果前送出的查詢，回應的可能是訂單用掉資格之前的狀態；失敗時下單後則完全沒有結果。
  // 兩者都改查一次，仍在呼叫端等待的同一個查詢內。
  const isOutdatedByOrder = () => sentOrderCount !== settledOrderCount && !isUnmounted && authStore.isAuthenticated
  try {
    const latestStatus = await getMyQueueStatus(eventId)
    if (latestStatus.status === 'Admitted' && isOutdatedByOrder()) return queryQueueStatus(isAfterJoining, sentJoinCount)
    // 仍為已入場代表這次資格沒有被結果不明的訂單用掉，之後到期要照常說明。
    if (latestStatus.status === 'Admitted' && sentOrderCount === settledOrderCount) isAdmissionUsedByOrder = false
    // 下單被拒時頁面頂端已說明資格逾時，不重複顯示。
    if (
      queueStatus.value?.status === 'Admitted' &&
      latestStatus.status === 'Expired' &&
      !isAdmissionUsedByOrder &&
      errorMessage.value !== QUEUE_ADMISSION_REJECTED_MESSAGE
    ) {
      hasAdmissionExpiredDuringStay.value = true
    }
    // 重新載入等的是同一個查詢，須在它繼續之前解除，否則會再顯示提醒，或移除說明剛顯示就被清空。
    if (isConfirmingUnknownJoin) resolveUnknownOrderIfJoined(latestStatus)
    queueStatus.value = latestStatus
    isQueueStatusStale.value = false
    clearQueueQueryError()
  } catch (error) {
    if (isOutdatedByOrder()) return queryQueueStatus(isAfterJoining, sentJoinCount)
    // 登入失效後頁面已提示登入，查詢失敗的訊息只會蓋掉頂端仍需要看到的「結果不明」。
    if (!authStore.isAuthenticated) return true
    // 等待中的一次查詢失敗不代表失去排隊位置，留在等待畫面繼續查詢。
    if (showQueueWaiting.value) {
      isQueueStatusStale.value = true
      startQueuePolling()
      return true
    }
    // 加入之前送出的查詢隨後會再查一次；加入成功後的查詢失敗由呼叫端改顯示等待畫面。
    if (sentJoinCount !== joinAttemptSettledCount || isAfterJoining) return false
    // 載入失敗的錯誤附帶「重試」，被這則訊息取代後買家就無法重新載入；重試時會一併查排隊狀態。
    const isShowingLoadError = isLoadFailed.value && errorMessage.value !== ''
    if (!isShowingLoadError) {
      queueQueryErrorText = toErrorMessage(error, '查詢排隊狀態失敗')
      showPageError(queueQueryErrorText)
      isShowingQueueQueryError = true
    }
    return false
  }

  if (!queueStatus.value.queueModeEnabled || queueStatus.value.status !== 'Waiting') {
    stopQueuePolling()
    return true
  }

  startQueuePolling()
  return true
}

async function handleJoinQueue(): Promise<void> {
  if (!authStore.isAuthenticated) {
    router.push({ path: '/login', query: { redirect: route.fullPath } })
    return
  }

  joiningQueue.value = true
  joinAttemptStartedCount++
  submittedOrderCountAtJoin = submittedOrderCount
  // 清掉上一次的訊息，但保留「未收到下單結果」。
  showPageError(findRetainedUnknownMessage())
  try {
    await joinQueue(eventId, captchaToken.value, captchaAnswer.value)
    // 驗證碼為一次性（後端 GETDEL 核對後即刪除），加入成功後舊 token 已失效。必須清空，
    // 否則排隊資格逾時、再次出現「加入排隊」畫面時，上方 watch 因 token 非空而不換發，
    // 使用者第一次重新加入必定因舊 token 失敗。
    captchaAnswer.value = ''
    captchaToken.value = ''
    hasAdmissionExpiredDuringStay.value = false
    isAdmissionUsedByOrder = false
    resolveUnknownOrderByJoining()
    clearQueueQueryError()
    if (!(await refreshQueueStatusAfterJoining(true))) {
      // 加入 API 回應成功代表已在佇列；若其實已入場，下一次查詢就會更正。
      queueStatus.value = { queueModeEnabled: true, status: 'Waiting', waitingCount: null, admissionExpiresAtUtc: null }
      isQueueStatusStale.value = true
      startQueuePolling()
    }
    if (showJoinPrompt.value) {
      void refreshCaptcha()
    }
  } catch (error) {
    // 驗證碼錯誤：顯示提示、清空輸入並自動換發新的驗證碼，停留在原畫面，不觸發座位/票種資料的
    // 清空或重新整理（CAPTCHA-BW-QUEUE-002）。判斷依據 MUST 是後端回傳的可區分 title
    // （"CaptchaInvalid"），不是泛用的 400 狀態碼，與 LoginPage／RegisterPage 一致。
    // 後端先核對驗證碼才檢查實名，驗證碼此時已消耗，必須換發；不進入排隊等待畫面（BW-RN-EVENT-006）。
    if (isRealNameRequiredError(error)) {
      isRealNameRejectedByServer.value = true
      captchaAnswer.value = ''
      void refreshCaptcha()
      return
    }
    // 後端先核對驗證碼再檢查販售期間，驗證碼已消耗。SalesNotOpen 加入畫面仍在，需換發；
    // SalesClosed 會隱藏加入畫面，換發的驗證碼沒人用，也違反「非販售中不載入驗證碼」（design.md 決策 4）。
    const salesWindowErrorTitle = getSalesWindowErrorTitle(error)
    // 已停售訊息由販售提示（salesPromptTitle）顯示，不再設 errorMessage，避免同一句出現兩次。
    if (salesWindowErrorTitle === 'SalesClosed') {
      isSalesClosedByServer.value = true
      captchaAnswer.value = ''
      return
    }
    if (salesWindowErrorTitle === 'SalesNotOpen') {
      showPageError(SALES_NOT_OPEN_MESSAGE)
      captchaAnswer.value = ''
      void refreshCaptcha()
      return
    }
    if (error instanceof ApiError && error.problem?.title === 'CaptchaInvalid') {
      showPageError(toErrorMessage(error, '驗證碼錯誤，請重新輸入'))
      captchaAnswer.value = ''
      void refreshCaptcha()
      return
    }
    if (isUnknownResult(error)) {
      await resolveUnknownJoinResult()
      return
    }
    // 後端在驗證碼核對通過（已消耗）之後仍可能因其他原因失敗（活動狀態衝突、DB/Redis 例外），
    // 前端無法分辨驗證碼是否已被消耗，一律換發；未消耗的情形（例如 429）只是多一次請求，無副作用。
    showPageError(toErrorMessage(error, '加入排隊失敗'))
    captchaAnswer.value = ''
    void refreshCaptcha()
  } finally {
    joiningQueue.value = false
  }
}

// 可能已加入排隊：以重新查詢的狀態為準，仍停在加入畫面才請買家再加入一次。
async function resolveUnknownJoinResult(): Promise<void> {
  captchaAnswer.value = ''
  captchaToken.value = ''
  resolveUnknownOrderIfJoined(queueStatus.value)
  isConfirmingUnknownJoin = true
  await refreshQueueStatusAfterJoining(false)
  isConfirmingUnknownJoin = false
  if (showJoinPrompt.value) {
    // 查詢失敗的訊息由這則取代：買家要知道的是能不能再加入一次。
    showPageError(JOIN_RESULT_UNKNOWN_MESSAGE)
    void refreshCaptcha()
    return
  }
  hasAdmissionExpiredDuringStay.value = false
  clearQueueQueryError()
}

function isNotFoundError(error: unknown): boolean {
  return error instanceof ApiError && error.status === 404
}

// 下單失敗後、離頁失敗後與「重試」的載入可能重疊，只有最近一次開始的那次可以改寫畫面。
let latestLoadSequence = 0
let latestLoad: Promise<boolean> = Promise.resolve(false)

// 回傳座位與票種是否已更新為最新結果；下單失敗後據此決定能否判斷哪些選擇失效。
// 被較新的載入取代時回傳那一次的結果，呼叫端才不會依舊資料判斷或提早解除送出鎖。
function loadData(): Promise<boolean> {
  latestLoad = runLoad(++latestLoadSequence)
  return latestLoad
}

async function runLoad(sequence: number): Promise<boolean> {
  let isRefreshed = false
  loading.value = true
  errorMessage.value = ''
  try {
    // 用 allSettled：活動不存在時座位／票種端點同樣回 404，Promise.all 會拿到最先拒絕的錯誤，
    // 無法分辨「活動不存在」與「載入失敗」；改以活動請求的結果判定。
    const [eventResult, seatsResult, ticketTypesResult] = await Promise.allSettled([
      getEventById(eventId),
      getEventSeats(eventId),
      getTicketTypes(eventId),
    ])
    if (sequence !== latestLoadSequence) return latestLoad
    if (eventResult.status === 'rejected' && isNotFoundError(eventResult.reason)) {
      event.value = null
      seats.value = []
      ticketTypes.value = []
    } else {
      // 只在全部成功後才寫入：任一請求失敗時保留上一次的畫面狀態並顯示載入失敗。
      for (const result of [eventResult, seatsResult, ticketTypesResult]) {
        if (result.status === 'rejected') throw result.reason
      }
      event.value = (eventResult as PromiseFulfilledResult<EventSummary>).value
      seats.value = (seatsResult as PromiseFulfilledResult<EventSeat[]>).value
      ticketTypes.value = (ticketTypesResult as PromiseFulfilledResult<TicketType[]>).value
      // 圖片可能只是暫時失敗：重新取得活動資料後讓它再載入一次。
      isPosterLoadFailed.value = false
    }
    isRefreshed = true
    // 離開本頁後才到的回應：不再查詢排隊與實名狀態。
    if (isUnmounted) return isRefreshed

    if (authStore.isAuthenticated && event.value?.isRealNameRequired) {
      void loadRealNameStatus()
    }

    if (authStore.isAuthenticated && event.value?.isQueueModeEnabled) {
      await refreshQueueStatus()
    } else {
      stopQueuePolling()
      queueStatus.value = null
    }
  } catch (error) {
    showPageError(toErrorMessage(error, '載入活動資訊失敗'))
    isLoadFailed.value = true
  } finally {
    if (sequence === latestLoadSequence) loading.value = false
  }
  // 等排隊狀態的期間也可能開始了較新的載入。
  return sequence === latestLoadSequence ? isRefreshed : latestLoad
}

function buildCountSelections(): PlaceOrderSelection[] {
  return countTicketTypes.value
    .filter((t) => (countQuantities[t.id] ?? 0) > 0)
    .map((t) => ({ eventSeatId: null, ticketTypeId: t.id, quantity: countQuantities[t.id] }))
}

function clearSelections(): void {
  selectedSeats.value = []
  for (const ticketTypeId of Object.keys(countQuantities)) {
    countQuantities[ticketTypeId] = 0
  }
}

// 移除最新資料中已無法購買的選擇，回傳給買家看的說明；沒有失效項目時回傳空字串。
function removeInvalidSelections(ticketTypeNames: Map<string, string>): string {
  const invalid = findInvalidSelections(
    { seats: selectedSeats.value, countQuantities },
    { seats: seats.value, ticketTypes: ticketTypes.value },
  )
  if (invalid.seats.length === 0 && invalid.counts.length === 0) return ''

  selectedSeats.value = selectedSeats.value.filter((seat) => !invalid.seats.includes(seat))
  for (const { ticketTypeId, keptQuantity } of invalid.counts) {
    countQuantities[ticketTypeId] = keptQuantity
  }
  // 買家可能在重新查詢期間回到確認步驟先勾選，那次同意是針對移除前的內容。
  isNoticeAgreed.value = false
  return buildInvalidSelectionMessage(invalid, ticketTypeNames)
}

// 若 loadData() 失敗就無從判斷哪些選擇失效，全部保留並回傳空字串。
async function reloadAndRemoveInvalidSelections(): Promise<string> {
  // 名稱須在重新載入前記下：載入後該票種可能已不存在。
  const ticketTypeNames = new Map(ticketTypes.value.map((ticketType) => [ticketType.id, ticketType.zoneCode]))
  const isRefreshed = await loadData()
  // 重新載入不一定會等進行中的到期查詢（例如活動已不是熱門搶購）；不等它結束，說明剛放進結帳列就會因畫面改變而被清除。
  await pendingQueueStatusQuery
  return isRefreshed ? removeInvalidSelections(ticketTypeNames) : ''
}

const { retryWithFocus } = useRetryFocus()
const pageRef = ref<HTMLElement>()

function findRetryLoadFocusTarget(): HTMLElement | null | undefined {
  // 依序：仍失敗的重試鈕、載入出的活動標題、找不到活動區塊；後者被下單結果不明訊息取代時改聚焦該訊息
  const selectors = ['.load-retry', '.info-column h1', '.event-not-found', '.page-error']
  return selectors.map((selector) => pageRef.value?.querySelector<HTMLElement>(selector)).find(Boolean)
}

async function handleRetryLoad(): Promise<void> {
  // 按鈕要等畫面更新才消失，連按時不可送出第二次請求；訂單送出中也不可重試，否則結束時會解除那筆訂單的送出鎖。
  if (loading.value || submitting.value) return

  // 下單失敗後的重新載入也可能失敗，此時已選內容尚未檢查；檢查完成前與該流程一樣不可送出（BW-KEEP-006）。
  submitting.value = true
  try {
    showReloadedSelectionResult(await reloadAndRemoveInvalidSelections())
  } finally {
    submitting.value = false
  }
}

// 載入期間買家可能已重新加入排隊而解除「結果不明」，此時只說明被移除的選擇。
function showReloadedSelectionResult(invalidSelectionMessage: string): void {
  if (isOrderResultUnknown) showUnknownOrderResult(invalidSelectionMessage !== '')
  else if (invalidSelectionMessage !== '') showCheckoutMessage(invalidSelectionMessage)
}

function buildOrderFailureMessage(error: unknown, invalidSelectionMessage: string): string {
  // 衝突的 detail 是英文加 GUID，且只報第一個失效項目，不顯示給買家。
  if (error instanceof ApiError && error.status === 409 && error.problem?.title === 'Conflict') {
    return invalidSelectionMessage || KEPT_AFTER_CONFLICT_MESSAGE
  }
  const message = toErrorMessage(error, '下單失敗，可能有座位已被搶先鎖定或售出，請重新選擇')
  return invalidSelectionMessage ? `${message} ${invalidSelectionMessage}` : message
}

// 訂單可能已成立：不說「下單失敗」，也不逐項說明失效原因，因為座位可能就是被這筆訂單保留。
async function handleUnknownOrderResult(): Promise<void> {
  isOrderResultUnknown = true
  hasRemovedByUnknownOrder = false
  isUnknownReminderDismissed = false
  isAdmissionUsedByOrder = true
  settledOrderCount++
  hasAdmissionExpiredDuringStay.value = false
  const hadLeftBeforeReload = hasLeftPage
  if (hadLeftBeforeReload) notifyUnknownOrderResult()
  await returnToSelectionStep()
  const reload = reloadAndRemoveInvalidSelections()
  // 載入期間買家就可能重新加入排隊，不能等載入完成才提醒；載入開始時會清空頂端，所以在它之後顯示。
  showUnknownOrderResult(false)
  const invalidSelectionMessage = await reload
  // 重新載入最長等 30 秒，買家在這段期間離開就看不到頁面上的訊息；已關閉提醒的買家看過了，不再提醒。
  const isReminderNeeded = isOrderResultUnknown && !isUnknownReminderDismissed
  if (isReminderNeeded && hasLeftPage && !hadLeftBeforeReload) notifyUnknownOrderResult()
  showReloadedSelectionResult(invalidSelectionMessage)
}

function notifyUnknownOrderResult(): void {
  ElMessage.warning({ message: ORDER_RESULT_UNKNOWN_MESSAGE, duration: 10_000, showClose: true })
}

function showUnknownOrderResult(hasRemovedSelections: boolean): void {
  if (isUnknownReminderDismissed && !hasRemovedSelections) return
  isUnknownReminderDismissed = false
  if (hasRemovedSelections) hasRemovedByUnknownOrder = true
  showCheckoutMessage(
    hasRemovedByUnknownOrder
      ? `${ORDER_RESULT_UNKNOWN_MESSAGE}${REMOVED_BY_UNKNOWN_ORDER_NOTE}`
      : ORDER_RESULT_UNKNOWN_MESSAGE,
  )
}

// 排隊畫面與查無活動時沒有結帳列與確認步驟。
const hasCheckoutArea = computed(() => event.value !== null && !showJoinPrompt.value && !showQueueWaiting.value)

// 原本要放在結帳列或確認步驟的訊息：沒有這兩處時只能放在頁面頂端。
function showCheckoutMessage(message: string): void {
  // 查無活動時只保留「結果不明」：其他下單訊息放到頂端會蓋掉「找不到這個活動」。
  if (event.value === null && !message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE)) return
  const retained = message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE) ? findRetainedUnknownMessage() : ''
  if (!hasCheckoutArea.value) {
    actionErrorMessage.value = ''
    // 同一則提醒可能已先移到頂端，且還沒有移除說明：就地換成這一則，並列的其他錯誤才不會被蓋掉。
    if (retained !== '') {
      errorMessage.value = errorMessage.value.replace(retained, message)
      return
    }
    // 載入失敗的訊息附帶「重試」，用 showPageError 覆蓋會讓買家無法重新載入，所以接在它後面。
    // 「結果不明」與頂端的其他錯誤（排隊查詢失敗、加入排隊失敗）是兩件事，也要並列。
    const isAppendable = isLoadFailed.value || message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE)
    if (isAppendable && errorMessage.value !== '') errorMessage.value = `${errorMessage.value} ${message}`
    else showPageError(message)
  } else {
    // 提醒移到頂端後結帳列又出現（例如加入排隊時得知已停售）：移回結帳列，同一則不可出現兩次。
    if (retained !== '') errorMessage.value = errorMessage.value.replace(retained, '').trim()
    actionErrorMessage.value = message
  }
}

// 結帳列消失或重新出現時，舊的操作錯誤已不成立；只有「結果不明」仍需要買家看到，改放頁面頂端。
// flush: 'sync'：先清除舊訊息、再由後續流程寫入新訊息，不依賴非同步執行的先後。
watch(
  hasCheckoutArea,
  (isShown) => {
    const message = actionErrorMessage.value
    actionErrorMessage.value = ''
    if (!isShown && message.startsWith(ORDER_RESULT_UNKNOWN_MESSAGE)) showCheckoutMessage(message)
  },
  { flush: 'sync' },
)

// 送出前重新加總，不只依賴各輸入元件的 max 屬性把關（design.md 決策 3 風險緩解）。
// 「下一步」與「確認訂單」共用；未通過時不清除既有錯誤，只覆寫為限購提示。
function isWithinOrderLimit(): boolean {
  const totalCount = selectedSeats.value.length + countTotal.value
  if (totalCount > maxTicketsPerOrder.value) {
    showAutoClearableError('limit', buildOrderLimitMessage())
    return false
  }
  return true
}

function handleNextStep(): void {
  if (!canPurchase.value || !hasSelections.value) return
  if (!isWithinOrderLimit()) return

  errorMessage.value = ''
  actionErrorMessage.value = ''
  isOrderResultUnknown = false
  void router.push({ query: { ...route.query, step: 'confirm' } })
}

// 與瀏覽器上一頁同一路徑：確認步驟只能由「下一步」push 進入，上一筆紀錄一定是本活動的選位步驟（design.md 決策 1）。
function handleBackToSelection(): void {
  router.back()
}

const KEPT_AFTER_CONFLICT_MESSAGE = '下單失敗，部分座位或票券可能已無法購買；你的選擇已保留，請稍後再試一次'
const ORDER_RESULT_UNKNOWN_MESSAGE = '未收到下單結果，訂單可能已成立。請先到「我的訂單」確認，再決定是否重新下單。'
const REMOVED_BY_UNKNOWN_ORDER_NOTE = '部分選擇目前無法購買，可能已由這筆訂單保留，已從選擇中移除。'
const JOIN_RESULT_UNKNOWN_MESSAGE = '未收到加入排隊的結果，請再加入一次；若先前已加入，不會影響原本的順位。'
const ORDER_PLACED_MESSAGE = '訂單已建立，請到「我的訂單」完成付款'

async function openOrderDetailAfterOrderPlaced(orderId: string): Promise<void> {
  // 導頁失敗有兩種形式：檔案載入失敗等錯誤會 reject，被守衛取消則 resolve 成 NavigationFailure。
  let isNavigated: boolean
  try {
    // replace 取代確認步驟這筆紀錄，上一頁回到選位步驟，不回到已送出的確認畫面。
    isNavigated = !(await router.replace({ name: 'order-detail', params: { id: orderId } }))
  } catch {
    isNavigated = false
  }
  if (!isNavigated) {
    // 訂單已建立，不能落入下單失敗處理讓買家以為要重下。改以訊息告知，
    // 退回選位並重新載入，已下單的座位顯示為不可選，避免再按一次重複下單。
    ElMessage.success(ORDER_PLACED_MESSAGE)
    // 買家另點連結取代了這次導頁：頁面正在離開，不再改步驟或重新載入（避免取消買家的導覽、卸載後重啟輪詢）。
    clearSelections()
    if (hasLeftPage) {
      isReloadNeededAfterFailedLeave = true
      return
    }
    await returnToSelectionStep()
    await loadData()
  }
}

async function handleConfirmOrder(): Promise<void> {
  if (submitting.value || !isNoticeAgreed.value) return
  const countSelections = buildCountSelections()
  if (selectedSeats.value.length === 0 && countSelections.length === 0) return
  if (!isWithinOrderLimit()) return

  submitting.value = true
  submittedOrderCount++
  errorMessage.value = ''
  actionErrorMessage.value = ''
  isOrderResultUnknown = false
  const joinCountAtSubmit = joinAttemptSettledCount
  try {
    const { id } = await placeOrder([
      ...selectedSeats.value.map((s) => ({ eventSeatId: s.eventSeatId, ticketTypeId: s.ticketTypeId })),
      ...countSelections,
    ])
    isAdmissionUsedByOrder = true
    settledOrderCount++
    // 送出途中的到期查詢可能已先回 Expired；資格是被這筆訂單用掉的，不是到期。
    hasAdmissionExpiredDuringStay.value = false
    // 買家已離開本頁時不導頁：不能把買家從他選擇的頁面拉走，只告知訂單已建立。
    if (hasLeftPage) {
      ElMessage.success(ORDER_PLACED_MESSAGE)
      clearSelections()
      isReloadNeededAfterFailedLeave = true
      return
    }
    await openOrderDetailAfterOrderPlaced(id)
  } catch (error) {
    // 401（換發也失敗）不能指望 App.vue 的全域 watcher 導頁——那個 watcher 只在目前路由
    // 的 meta 標示 requiresAuth/requiresAdmin 時才會導向登入頁，而活動詳情頁是公開頁
    // （未登入也能瀏覽選位，見 buyer-web-ui spec），route meta 沒有這個標記，watcher 不會
    // 處理這裡的登入失效。必須在這個元件自己攔截 401，直接導向登入頁，不落入下面「下單
    // 失敗」的一般錯誤處理，否則會顯示誤導訊息。
    // redirect 用不含 query 的 path：登入後回到選位步驟，而不是會被正規化掉的確認步驟（BW-CONFIRM-009）。
    if (error instanceof ApiError && error.status === 401) {
      if (hasLeftPage) return
      router.push({ path: '/login', query: { redirect: route.path } })
      return
    }
    // 以下分流都保留已選內容、不重新載入座位與票種，差別在停在哪一步：照原樣重試就可能成功的錯誤（429、SalesNotOpen）
    // 停在確認步驟，其他退回選位（design.md 決策 3）。
    // 排隊資格不足（未入場或已逾時）：導回排隊等待畫面重新查詢狀態，不清空已選內容、不刷新座位/
    // 票種資料——這不代表座位或庫存資料有變動（buyer-web-ui spec BW-QUEUE-004，MUST 同時檢查
    // status 與 title 兩者，title 不符時落入下方一般失敗處理，見 BW-QUEUE-006）。
    if (error instanceof ApiError && error.status === 403 && error.problem?.title === 'QueueAdmissionRequired') {
      showPageError(QUEUE_ADMISSION_REJECTED_MESSAGE)
      const joinCountAtRejection = joinAttemptStartedCount
      settledOrderCount++
      hasAdmissionExpiredDuringStay.value = false
      await returnToSelectionStep()
      if (!(await refreshQueueStatus())) {
        // 先前得知的 Admitted 或非熱門搶購模式已被這次拒絕推翻，留在原狀態會讓買家繼續下單。
        // 送出後又有加入排隊成功或結果不明時，畫面以那次加入的結果為準。
        if (joinCountAtSubmit === joinAttemptSettledCount) {
          queueStatus.value = { queueModeEnabled: true, status: 'Expired', waitingCount: null, admissionExpiresAtUtc: null }
        }
        // 查詢失敗的訊息蓋掉了拒絕原因；頂端若是載入失敗則維持原樣，保住「重試」。
        if (
          joinCountAtRejection === joinAttemptStartedCount &&
          isShowingQueueQueryError &&
          errorMessage.value !== QUEUE_ADMISSION_REJECTED_MESSAGE
        ) {
          errorMessage.value = `${QUEUE_ADMISSION_REJECTED_MESSAGE} ${errorMessage.value}`
        }
      }
      return
    }
    // 未登記實名：顯示登記引導，不顯示泛用錯誤、不清空已選內容——登記後回到本頁即可再送出（BW-RN-EVENT-005）。
    if (isRealNameRequiredError(error)) {
      isRealNameRejectedByServer.value = true
      await returnToSelectionStep()
      return
    }
    // 請求頻率限制：顯示提示但不清空已選內容、不刷新資料——這代表發送過快，不是資料已變動
    // （buyer-web-ui spec BW-QUEUE-005）。
    if (error instanceof ApiError && error.status === 429) {
      showCheckoutMessage('請求過於頻繁，請稍後再試')
      return
    }
    // 販售期間外：後端檢查販售期間時尚未鎖定座位或庫存，選擇仍有效，不清空、不重新載入。
    // SalesNotOpen 不覆寫推導狀態，時鐘偏快的買家才能在真正開賣後重試（design.md 決策 4）。
    const salesWindowErrorTitle = getSalesWindowErrorTitle(error)
    // 已停售訊息由販售提示（salesPromptTitle）顯示，不再設 errorMessage，避免同一句出現兩次。
    if (salesWindowErrorTitle === 'SalesClosed') {
      isSalesClosedByServer.value = true
      await returnToSelectionStep()
      return
    }
    if (salesWindowErrorTitle === 'SalesNotOpen') {
      showCheckoutMessage(SALES_NOT_OPEN_MESSAGE)
      return
    }
    if (isUnknownResult(error)) {
      await handleUnknownOrderResult()
      return
    }
    // 其餘失敗（座位被搶、計數庫存於送出當下已變動、後端其他驗證失敗）：重新載入後只移除已無法購買的選擇。
    // 重新載入也失敗時，載入錯誤顯示在頂端、下單失敗顯示在結帳列，兩則並存，買家兩件事都看得到（BW-FLOW-007）。
    await returnToSelectionStep()
    showCheckoutMessage(buildOrderFailureMessage(error, await reloadAndRemoveInvalidSelections()))
  } finally {
    submitting.value = false
  }
}

onMounted(() => {
  salesClockTimer = window.setInterval(() => {
    nowMs.value = Date.now()
  }, SALES_CLOCK_INTERVAL_MS)
  document.addEventListener('visibilitychange', handleVisibilityChange)
  void loadData()
})
onUnmounted(() => {
  hasLeftPage = true
  isUnmounted = true
  removeAfterEachHook()
  removeErrorHook()
  stopQueuePolling()
  if (salesClockTimer !== null) {
    window.clearInterval(salesClockTimer)
    salesClockTimer = null
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  checkoutBarObserver?.disconnect()
})
</script>

<template>
  <div ref="pageRef" v-loading="loading" class="event-detail-page">
    <el-alert
      v-if="errorMessage"
      class="page-error"
      tabindex="-1"
      role="alert"
      :title="errorMessage"
      type="error"
      :closable="!isLoadFailed"
      show-icon
      style="margin-bottom: 16px"
      @close="dismissPageError"
    />
    <el-button v-if="errorMessage && isLoadFailed" class="load-retry" :disabled="submitting" @click="(event: MouseEvent) => retryWithFocus(event, handleRetryLoad, findRetryLoadFocusTarget)">重試</el-button>

    <template v-if="event">
      <div class="layout">
        <aside class="info-column">
          <!-- src 必須排在最後：WebKit 在設定 src 當下就發出請求，之後才設定的 referrerpolicy 來不及生效。 -->
          <img
            v-if="event.posterUrl && !isPosterLoadFailed"
            alt=""
            class="poster"
            referrerpolicy="no-referrer"
            :src="event.posterUrl"
            @error="isPosterLoadFailed = true"
          />
          <h1 tabindex="-1">{{ event.title }}</h1>
          <p class="start-at">{{ formatDateTimeWithWeekday(event.startAtUtc) }}</p>
          <p class="venue-name">{{ event.venueName }}</p>
          <el-button v-if="salesStatus === 'Open' && !showConfirmStep" class="jump-to-purchase" @click="scrollToPurchaseColumn">
            {{ hasCheckoutArea && seats.length > 0 ? '前往選位' : '前往購票' }}
          </el-button>
          <p class="sales-window">
            販售期間：{{ event.salesStartAtUtc ? formatDateTime(event.salesStartAtUtc) : '即日起' }} ～
            {{ formatDateTime(getEffectiveSalesEndAtUtc(event)) }}
          </p>
          <p v-if="salesStatus" class="sales-status"><SalesStatusTag :status="salesStatus" /></p>
          <p v-if="event.isRealNameRequired" class="real-name-tag">本活動需實名</p>
          <p v-if="event.description" class="description">{{ event.description }}</p>
          <el-table :data="ticketTypes" size="small" empty-text="尚未設定票種">
            <el-table-column prop="zoneCode" label="分區" />
            <el-table-column label="票價">
              <template #default="{ row }">{{ formatCurrency(row.price) }}</template>
            </el-table-column>
          </el-table>
        </aside>

        <section ref="purchaseColumnRef" class="purchase-column">
          <h2 v-if="!showConfirmStep" ref="purchaseHeadingRef" tabindex="-1">選位購票</h2>

          <el-alert
            v-if="salesPromptKind"
            class="sales-prompt"
            :type="salesPromptType"
            :closable="false"
            :title="salesPromptTitle"
            style="margin-bottom: 16px"
          />

          <el-alert
            v-if="!authStore.isAuthenticated"
            type="info"
            :closable="false"
            title="請先登入才能選位或購買計數票種"
            style="margin-bottom: 16px"
          />

          <div v-if="showRealNameGuide" class="real-name-guide" role="status">
            <span>購票前需先登記實名</span>
            <router-link :to="realNameRegisterPath" class="real-name-guide-link">前往登記</router-link>
          </div>

          <div :class="{ 'admission-hint': admissionPromptText }">
            <!-- 朗讀區域恆存在、內容才變動，螢幕閱讀器才會念出；剩餘時間放在外面，避免每秒朗讀。 -->
            <p role="status" class="admission-prompt">{{ admissionPromptText }}</p>
            <p v-if="isAdmissionShown && !isAdmissionElapsed" class="admission-remaining-row">
              剩餘時間 <span role="timer" class="admission-remaining">{{ admissionRemainingText }}</span>
            </p>
          </div>

          <!-- 等待畫面是排隊後才插入的，放在裡面的朗讀區域不一定會被念出，因此另放一個恆存在的區域。 -->
          <p role="status" class="visually-hidden queue-announcement">{{ queueAnnouncement }}</p>

          <p role="status" class="visually-hidden queue-stale-announcement">{{ queueStaleNotice }}</p>
          <QueueWaitingPanel
            v-if="showQueueWaiting"
            :waiting-count="queueStatus?.waitingCount ?? null"
            :stale-notice="queueStaleNotice"
          />

          <div v-else-if="showJoinPrompt" class="join-prompt">
            <el-alert
              type="warning"
              :closable="false"
              title="這個活動目前為熱門搶購模式，請先加入排隊"
              style="margin-bottom: 16px"
            />
            <div class="captcha-row">
              <img v-if="captchaImageBase64" :src="`data:image/png;base64,${captchaImageBase64}`" alt="驗證碼圖片" class="captcha-image" />
              <el-button type="default" @click="refreshCaptcha()">看不清楚？換一張</el-button>
            </div>
            <el-alert v-if="captchaLoadError" :title="captchaLoadError" type="warning" show-icon style="margin: 8px 0" />
            <label for="queue-captcha-answer" class="captcha-label">驗證碼輸入</label>
            <el-input
              id="queue-captcha-answer"
              v-model="captchaAnswer"
              placeholder="請輸入驗證碼"
              maxlength="16"
              style="width: 160px; margin: 4px 0 8px"
            />
            <div>
              <el-button type="primary" :loading="joiningQueue" :disabled="!captchaToken" @click="handleJoinQueue">加入排隊</el-button>
            </div>
          </div>

          <section v-else-if="showConfirmStep" class="confirm-step" aria-labelledby="confirm-step-heading">
            <h2 id="confirm-step-heading" ref="confirmHeadingRef" tabindex="-1">確認訂單內容</h2>
            <ul v-if="selectedSeats.length > 0" class="confirm-seat-list">
              <li v-for="seat in selectedSeats" :key="seat.eventSeatId" class="confirm-seat-item">
                <span>{{ seat.zoneCode }}-{{ seat.seatNumber }}</span>
                <span>{{ formatCurrency(seat.price) }}</span>
              </li>
            </ul>
            <ul v-if="confirmCountTicketTypes.length > 0" class="confirm-count-list">
              <li v-for="ticketType in confirmCountTicketTypes" :key="ticketType.id" class="confirm-count-item">
                <span>{{ ticketType.zoneCode }}</span>
                <span class="confirm-count-unit">{{ formatCurrency(ticketType.price) }} × {{ countQuantities[ticketType.id] }}</span>
                <span>{{ formatCurrency(ticketType.price * countQuantities[ticketType.id]) }}</span>
              </li>
            </ul>
            <p class="confirm-total">總金額 {{ formatCurrency(totalPrice) }}</p>
            <ul class="confirm-notice">
              <li>確認訂單後，系統為你保留 {{ ORDER_HOLD_MINUTES }} 分鐘；期限內未付款，訂單會自動取消並釋出座位與票券。</li>
              <li>付款完成後才會出票，票券與 QR Code 可在「我的訂單」查看。</li>
              <li v-if="event.isRealNameRequired">本活動需實名，入場時須出示與登記資料相符的證件。</li>
            </ul>
            <el-checkbox v-model="isNoticeAgreed">我已閱讀並同意注意事項</el-checkbox>
            <el-alert
              v-if="actionErrorMessage"
              class="action-error"
              role="alert"
              :title="actionErrorMessage"
              type="error"
              show-icon
              :closable="false"
            />
            <div class="confirm-actions">
              <el-button :disabled="submitting" @click="handleBackToSelection">返回改選</el-button>
              <el-button type="primary" :disabled="!isNoticeAgreed" :loading="submitting" @click="handleConfirmOrder">
                確認訂單
              </el-button>
            </div>
          </section>

          <template v-else>
          <p class="limit-hint" role="status">每筆訂單限購 {{ maxTicketsPerOrder }} 張{{ isOrderLimitReached ? '（已選滿）' : '' }}</p>

          <div class="quick-pick">
            <span class="quick-pick-label">區域隨選：</span>
            <el-select v-model="quickPickZone" :disabled="isSalesLocked" style="width: 110px">
              <el-option label="全部區域" :value="ALL_ZONES" />
              <el-option v-for="zoneCode in zoneOptions" :key="zoneCode" :label="`${zoneCode} 區`" :value="zoneCode" />
            </el-select>
            <!-- el-input-number 只在掛載時寫入 aria-disabled 與上下限，切換時重新掛載才不會留下舊值 -->
            <el-input-number
              :key="String(isOrderLimitReached)"
              :model-value="isOrderLimitReached ? 0 : quickPickCount"
              :min="quickPickInputBounds.min"
              v-aria-value-max="quickPickInputBounds.max"
              :max="quickPickInputBounds.max"
              :step="1"
              :precision="0"
              :disabled="isSalesLocked || isOrderLimitReached"
              style="width: 110px"
              @update:model-value="handleQuickPickCountChange"
            />
            <el-button :disabled="isSalesLocked" @click="handleQuickPick">自動選位</el-button>
          </div>

          <div v-for="(zone, zoneIndex) in seatZones" :key="zone.zoneCode" class="zone-block">
            <div v-if="zoneIndex === 0" class="seat-legend">
              <span class="seat-legend-item"><span class="seat-swatch" aria-hidden="true"></span>可選</span>
              <span class="seat-legend-item"><span class="seat-swatch seat-swatch--selected" aria-hidden="true"></span>已選</span>
              <span class="seat-legend-item"><span class="seat-swatch seat-swatch--unavailable" aria-hidden="true"></span>不可選</span>
            </div>
            <h3>
              <!-- id 用分區順序而非代碼：代碼可含空白，aria-controls 會把它拆成多個 id -->
              <button
                type="button"
                class="zone-toggle"
                :aria-expanded="isZoneExpanded(zone.zoneCode)"
                :aria-controls="`seat-zone-${zoneIndex}`"
                @click="toggleZone(zone.zoneCode)"
              >
                <span class="zone-toggle-title">{{ getZoneTitle(zone) }}</span>
                <span v-if="selectedCountByZone.has(zone.zoneCode)" class="zone-toggle-selected">
                  已選 {{ selectedCountByZone.get(zone.zoneCode) }}
                </span>
                <span class="zone-toggle-icon" aria-hidden="true"></span>
              </button>
            </h3>
            <div
              v-show="isZoneExpanded(zone.zoneCode)"
              :id="`seat-zone-${zoneIndex}`"
              class="seat-grid"
              :class="{ 'seat-grid--locked': isSalesLocked }"
              role="group"
              :aria-label="`${zone.zoneCode} 區座位`"
              @keydown="handleSeatGridKeydown($event, zone.seats)"
            >
              <div v-for="row in zone.rows" :key="row.rowLabel ?? ''" class="seat-row">
                <!-- 排已包含在每個座位的名稱裡，標籤只供視覺對照 -->
                <span v-if="row.rowLabel !== null" class="seat-row-label" aria-hidden="true">{{ row.rowLabel }} 排</span>
                <div class="seat-row-seats">
                  <!-- 不用原生 disabled：未登入者點選不可選座位仍要導向登入頁（BW-SEAT-A11Y-004） -->
                  <button
                    v-for="seat in row.seats"
                    :key="seat.eventSeatId"
                    type="button"
                    class="seat-btn"
                    :class="{ selected: isSelected(seat), sold: seat.status !== 'Available' }"
                    :data-seat-id="seat.eventSeatId"
                    :tabindex="tabStopSeatIdByZone.get(zone.zoneCode) === seat.eventSeatId ? 0 : -1"
                    :aria-pressed="isSelected(seat)"
                    :aria-label="getSeatLabel(seat)"
                    :title="getSeatLabel(seat)"
                    :aria-disabled="seat.status !== 'Available' ? 'true' : undefined"
                    @focus="handleSeatFocus(seat)"
                    @click="toggleSeat(seat)"
                  >
                    {{ seat.seatNumber }}
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div v-if="countTicketTypes.length > 0" class="count-purchase-section">
            <h2>計數購票</h2>
            <div v-for="ticketType in countTicketTypes" :key="ticketType.id" class="count-ticket-row">
              <span class="count-ticket-name">{{ ticketType.zoneCode }}</span>
              <span class="count-ticket-price">{{ formatCurrency(ticketType.price) }}</span>
              <span class="count-ticket-quantity">
                <template v-if="ticketType.availableQuantity === null">資料異常</template>
                <template v-else-if="ticketType.availableQuantity === 0">已售完</template>
                <template v-else>可售 {{ ticketType.availableQuantity }}</template>
              </span>
              <el-input-number
                :model-value="countQuantities[ticketType.id] ?? 0"
                :min="0"
                v-aria-value-max="countMaxFor(ticketType)"
                :max="countMaxFor(ticketType)"
                :step="1"
                :precision="0"
                :disabled="ticketType.availableQuantity === null || isSalesLocked"
                style="width: 110px"
                @change="(value: number | undefined) => handleCountChange(ticketType, value)"
              />
            </div>
          </div>

          <div ref="checkoutBarRef" class="checkout-bar">
            <el-alert
              v-if="actionErrorMessage"
              class="action-error"
              role="alert"
              :title="actionErrorMessage"
              type="error"
              show-icon
              :closable="false"
            />
            <p v-if="selectedSeats.length > 0" class="checkout-seat-list">
              {{ checkoutSeatPreview }}
              <template v-if="selectedSeats.length > SEAT_PREVIEW_LIMIT">等 {{ selectedSeats.length }} 個座位</template>
            </p>
            <p v-if="isAdmissionShown && !isAdmissionElapsed" class="checkout-admission-remaining">
              入場剩餘 {{ admissionRemainingText }}
            </p>
            <p aria-live="polite">已選 {{ selectedSeats.length }} 個座位、{{ countTotal }} 張計數票券，總金額 {{ formatCurrency(totalPrice) }}</p>
            <el-button
              ref="nextStepButtonRef"
              class="next-step-button"
              type="primary"
              :disabled="!canPurchase || !hasSelections"
              :loading="submitting"
              @click="handleNextStep"
            >
              下一步
            </el-button>
          </div>
          </template>
        </section>
      </div>
    </template>
    <el-empty v-else-if="!loading && !errorMessage" class="event-not-found" tabindex="-1" description="找不到這個活動" />
  </div>
</template>

<style scoped>
.load-retry {
  margin: -8px 0 16px;
}
.real-name-tag {
  display: inline-block;
  margin: 0 0 12px;
  padding: 2px 8px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  font-size: 13px;
  font-weight: 600;
}
.admission-prompt {
  margin: 0;
}
.admission-hint {
  margin-bottom: 16px;
  padding: 12px 16px;
  border: 1px solid var(--el-color-warning-light-5);
  border-radius: 4px;
  background-color: var(--el-color-warning-light-9);
  color: var(--color-text);
}
.admission-hint .admission-prompt {
  font-weight: 600;
}
.admission-remaining-row {
  margin: 4px 0 0;
}
/* 等寬數字：每秒更新時文字寬度不跳動 */
.admission-remaining {
  font-size: 20px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.checkout-admission-remaining {
  font-variant-numeric: tabular-nums;
}
.real-name-guide {
  display: flex;
  align-items: center;
  gap: 12px;
  margin-bottom: 16px;
  padding: 12px 16px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
  background: var(--color-bg-elevated);
}
.real-name-guide-link {
  color: var(--color-primary);
  font-weight: 600;
}
.event-detail-page {
  max-width: 1080px;
  margin: 32px auto;
  padding: 0 16px;
  /* 讓 .page-error 與 .join-prompt 的 z-index 只在本頁內比較，不會蓋住頁面外的浮層 */
  isolation: isolate;
}
/* 重新查詢最長約 30 秒，期間仍要能關閉訊息與加入排隊，因此疊在 v-loading 遮罩（z-index 2000）之上 */
.page-error,
.join-prompt {
  position: relative;
  z-index: 2001;
}
.layout {
  display: grid;
  grid-template-columns: 320px minmax(0, 1fr);
  gap: 32px;
  align-items: start;
  /* 標題、描述與分區名稱是主辦方輸入，可能含無斷點的長網址或英數字串，必須允許任意處斷行才不會撐出視窗 */
  overflow-wrap: anywhere;
}
@media (max-width: 720px) {
  .layout {
    grid-template-columns: minmax(0, 1fr);
  }
}
.info-column h1 {
  margin: 12px 0 4px;
  font-size: 22px;
}
.poster {
  width: 100%;
  border-radius: 8px;
  display: block;
}
/* 直式海報在單欄版面會把前往購票的按鈕推出首屏；寬高都設 auto 才會依原比例縮小 */
@media (max-width: 720px) {
  .poster {
    width: auto;
    max-width: 100%;
    max-height: 40vh;
    margin: 0 auto;
  }
}
.start-at {
  color: var(--color-text-secondary);
  margin: 0 0 4px;
}
.venue-name {
  color: var(--color-text-secondary);
  margin: 0 0 12px;
  /* 場館名稱是主辦方輸入，可能是沒有空格的長字串，要能任意處換行而不是撐寬頁面 */
  overflow-wrap: anywhere;
}
.description {
  white-space: pre-wrap;
  color: var(--color-text);
  margin: 0 0 16px;
}
.purchase-column h2 {
  margin-top: 0;
}
.jump-to-purchase {
  display: none;
}
@media (max-width: 720px) {
  .jump-to-purchase {
    display: flex;
    width: 100%;
    height: 44px;
    margin-bottom: 16px;
  }
}
.limit-hint {
  color: var(--color-text-secondary);
  font-size: 13px;
  margin: 0 0 12px;
}
.quick-pick {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-bottom: 20px;
  padding: 12px;
  background: var(--color-bg-elevated);
  border: 1px solid var(--color-border);
  border-radius: 6px;
}
.quick-pick-label {
  font-size: 13px;
  color: var(--color-text-secondary);
}
.count-purchase-section {
  margin-top: 20px;
}
.count-ticket-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--color-border);
}
.count-ticket-name {
  flex: 1;
}
.count-ticket-price,
.count-ticket-quantity {
  color: var(--color-text-secondary);
  font-size: 13px;
  white-space: nowrap;
}
.zone-block {
  margin-bottom: 12px;
}
.zone-block h3 {
  margin: 0;
  font-size: 14px;
}
.zone-toggle {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-height: 44px;
  padding: 8px 0;
  border: 0;
  border-bottom: 1px solid var(--color-border);
  background: none;
  color: var(--color-text);
  font: inherit;
  font-variant-numeric: tabular-nums;
  text-align: left;
  cursor: pointer;
}
.zone-toggle-title {
  min-width: 0;
  overflow-wrap: anywhere;
}
.zone-toggle-selected {
  flex-shrink: 0;
  color: var(--color-primary);
}
.zone-toggle-icon {
  flex-shrink: 0;
  width: 8px;
  height: 8px;
  margin: 0 6px 0 auto;
  border-right: 2px solid var(--color-text-secondary);
  border-bottom: 2px solid var(--color-text-secondary);
  transform: translateY(-2px) rotate(45deg);
  transition: transform 150ms ease-out;
}
.zone-toggle[aria-expanded='true'] .zone-toggle-icon {
  transform: translateY(2px) rotate(225deg);
}
@media (prefers-reduced-motion: reduce) {
  .zone-toggle-icon {
    transition: none;
  }
}
.seat-grid {
  --seat-width: 44px;
  --seat-height: 44px;
  padding: 12px 0 4px;
}
/* 緊湊尺寸只給滑鼠類裝置：判斷不出輸入裝置時維持好點的大尺寸 */
@media (hover: hover) and (pointer: fine) {
  .seat-grid {
    --seat-width: 36px;
    --seat-height: 28px;
  }
}
.seat-row {
  display: flex;
  gap: 8px;
}
.seat-row + .seat-row {
  margin-top: 12px;
}
.seat-row-label {
  flex-shrink: 0;
  min-width: 44px;
  line-height: var(--seat-height);
  font-size: 12px;
  color: var(--color-text-secondary);
  white-space: nowrap;
}
.seat-row-seats {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
}
.seat-btn {
  user-select: none;
  cursor: pointer;
  border: 1px solid var(--el-border-color);
  background: var(--color-bg-elevated);
  color: var(--color-text);
  border-radius: 4px;
  width: var(--seat-width);
  height: var(--seat-height);
  font-size: 12px;
  padding: 0;
  /* 供瀏覽器自行捲動（例如 Tab 進入座位）時使用：變數是結帳列的實際高度，無法量測時退回估計值 */
  scroll-margin-bottom: var(--seat-scroll-margin, 160px);
}
/* 觸控裝置點擊後會殘留 hover，讓座位看起來像已選，只在真正能懸停的裝置高亮 */
@media (hover: hover) and (pointer: fine) {
  .seat-btn:hover {
    border-color: var(--color-primary);
  }
  .seat-grid--locked .seat-btn:not(.selected):not(.sold):hover {
    border-color: var(--el-border-color);
  }
}
/* 須排在與座位共用的已選／不可選規則之前：特異度相同，放後面時 border 簡寫會蓋掉 dashed 與背景色 */
.seat-swatch {
  display: inline-block;
  width: 18px;
  height: 14px;
  border: 1px solid var(--el-border-color);
  border-radius: 3px;
  background: var(--color-bg-elevated);
}
.seat-btn.selected,
.seat-swatch--selected {
  background: var(--el-color-primary);
  border-color: var(--el-color-primary);
  color: #fff;
}
.seat-btn.sold,
.seat-swatch--unavailable {
  cursor: not-allowed;
  background: var(--el-fill-color-light);
  color: var(--color-text-secondary);
  border-color: var(--color-border);
  border-style: dashed;
  text-decoration: line-through;
}
.seat-grid--locked .seat-btn {
  cursor: default;
}
.seat-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--color-text-secondary);
}
.seat-legend-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}
.seat-swatch--unavailable {
  cursor: default;
}
.sales-window {
  color: var(--color-text-secondary);
  margin: 0 0 8px;
}
.sales-status {
  margin: 0 0 12px;
}
/* sticky 範圍是購票欄，手機單欄捲到資訊欄時不會擋住畫面（design.md 決策 2） */
.checkout-bar {
  position: sticky;
  bottom: 0;
  z-index: 1;
  margin-top: 24px;
  padding: 12px 0;
  background: var(--color-bg-elevated);
  border-top: 1px solid var(--color-border);
}
.checkout-bar p {
  margin: 0 0 8px;
}
.checkout-seat-list {
  color: var(--color-text-secondary);
  font-size: 13px;
}
.action-error {
  margin-bottom: 8px;
}
.confirm-seat-list,
.confirm-count-list {
  list-style: none;
  margin: 0 0 12px;
  padding: 0;
}
.confirm-seat-item,
.confirm-count-item {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 8px 0;
  border-bottom: 1px solid var(--color-border);
}
.confirm-count-item > :first-child {
  flex: 1;
}
.confirm-count-unit {
  color: var(--color-text-secondary);
  font-size: 13px;
  white-space: nowrap;
}
.confirm-total {
  margin: 0 0 16px;
  font-weight: 600;
}
.confirm-notice {
  margin: 0 0 12px;
  padding-left: 20px;
  color: var(--color-text-secondary);
  font-size: 13px;
}
.confirm-notice li {
  margin-bottom: 4px;
}
.confirm-step .el-checkbox {
  margin-bottom: 12px;
  /* 勾選框文字預設不換行，窄螢幕會撐出橫向捲動 */
  white-space: normal;
  height: auto;
}
.confirm-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.confirm-actions .el-button + .el-button {
  margin-left: 0;
}
.purchase-column > h2:focus-visible,
.confirm-step h2:focus-visible {
  outline: 2px solid var(--color-primary);
  outline-offset: 2px;
}
.captcha-label {
  display: block;
  margin-top: 8px;
}
.visually-hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.captcha-row {
  display: flex;
  align-items: center;
  gap: 12px;
}
.captcha-image {
  height: 48px;
}
</style>
