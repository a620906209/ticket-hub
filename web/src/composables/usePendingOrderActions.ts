import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import { cancelOrder, confirmOrder, getMyOrderDetail } from '../api/orders'
import { ApiError } from '../api/httpClient'
import type { MyOrderDetail } from '../types/apiResponses'
import { isUnknownResult, toErrorMessage } from '../utils/errors'
import { useHoldCountdown } from './useHoldCountdown'

type PendingOrderAction = 'confirm' | 'cancel'

interface PendingOrderActionDefinition {
  action: PendingOrderAction
  callApi: (id: string) => Promise<void>
  successMessage: string
  failureFallback: string
  targetStatus: 'Paid' | 'Cancelled'
  unknownResultMessage: string
}

// 本機時鐘略快時，一歸零就查會得到仍為 Pending，而每筆訂單只自動查一次；規格上限為 3 秒。
const EXPIRY_REFETCH_DELAY_MS = 2000
const RATE_LIMITED_MESSAGE = '請求過於頻繁，請稍後再試'
const PAYMENT_UNKNOWN_MESSAGE = '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否重新付款。'
const CANCEL_UNKNOWN_MESSAGE = '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否再次取消。'
const UNKNOWN_RESULT_MESSAGES = [PAYMENT_UNKNOWN_MESSAGE, CANCEL_UNKNOWN_MESSAGE]

function toDetailErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 404) return '找不到這筆訂單'
  if (error instanceof ApiError && error.status === 403) return '你沒有權限查看這筆訂單'
  return toErrorMessage(error, '載入訂單明細失敗')
}

function toActionErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError && error.status === 429) return RATE_LIMITED_MESSAGE
  return toErrorMessage(error, fallback)
}

function isUserDismissal(reason: unknown): boolean {
  return reason === 'cancel' || reason === 'close'
}

// OrderDetailPage 的「載入明細＋確認＋取消＋重新查詢」流程（原與結果頁共用，結果頁已由 order-confirmation-page 移除；
// order-pending-actions design.md 決策 2）。操作後一律重新查詢、以伺服器狀態為準，
// 前端不依錯誤類型推測訂單新狀態。
export function usePendingOrderActions() {
  const route = useRoute()
  // 只在同一條路由內切換 id 時才視為換訂單：離開到其他路由時 watcher 可能在卸載前先觸發，
  // 若不比對路由名稱，會以下一頁的 params.id 多送一次無用的明細請求。
  const routeName = route.name
  const orderId = ref(String(route.params.id))

  const order = ref<MyOrderDetail | null>(null)
  const isInitialLoading = ref(false)
  const isRefreshing = ref(false)
  const hasRefreshFailed = ref(false)
  const loadErrorMessage = ref('')
  const actionErrorMessage = ref('')
  const activeAction = ref<PendingOrderAction | null>(null)

  // contextVersion：切換訂單或卸載時遞增，丟棄舊訂單進行中的操作回應；
  // detailRequestVersion：每次明細請求遞增，只採用最新一次回應（沿用 OrderDetailPage 的 qrRequestVersion 模式）。
  let contextVersion = 0
  let detailRequestVersion = 0
  let expiryRefetchTimer: number | null = null
  let hasRefetchedAfterExpiry = false

  // 重新查詢失敗時畫面可能已過時：不讓使用者依過時狀態再次送出，也不顯示可能已失效的保留時間，
  // 避免訂單其實已付款或已取消時仍讓買家以為在保留中。
  const isCurrentPending = computed(() => order.value?.status === 'Pending' && !hasRefreshFailed.value)
  const canAct = isCurrentPending
  const canShowHeldUntil = isCurrentPending
  const { remainingText: holdRemainingText, isExpired: isHoldExpired } = useHoldCountdown(() =>
    canShowHeldUntil.value && order.value ? order.value.heldUntilUtc : null,
  )

  const isExpiryDelayOver = ref(false)

  async function fetchDetail(mode: 'initial' | 'refresh'): Promise<void> {
    const requestVersion = ++detailRequestVersion
    const requestedOrderId = orderId.value
    if (mode === 'initial') {
      order.value = null
      isInitialLoading.value = true
    } else {
      isRefreshing.value = true
    }
    try {
      const detail = await getMyOrderDetail(requestedOrderId)
      if (requestVersion !== detailRequestVersion) return
      order.value = detail
      // 到期自動查詢不會經過清除訊息的操作路徑；狀態已確定時，結果不明的提醒會與畫面矛盾。
      if (detail.status !== 'Pending' && UNKNOWN_RESULT_MESSAGES.includes(actionErrorMessage.value)) actionErrorMessage.value = ''
      hasRefreshFailed.value = false
      loadErrorMessage.value = ''
    } catch (error) {
      if (requestVersion !== detailRequestVersion) return
      loadErrorMessage.value = toDetailErrorMessage(error)
      if (mode === 'refresh') hasRefreshFailed.value = true
    } finally {
      if (requestVersion === detailRequestVersion) {
        isInitialLoading.value = false
        isRefreshing.value = false
      }
    }
  }

  // 結果不明時以重新查詢到的狀態判斷：已達成就視為成功，查不出來才請買家自行確認。
  function resolveUnknownResult(definition: PendingOrderActionDefinition): string {
    // 重新查詢失敗時 order 仍是操作前的 Pending，因此與「查到仍為 Pending」走同一分支。
    const status = order.value?.status
    if (status === definition.targetStatus) {
      ElMessage.success(definition.successMessage)
      return ''
    }
    return status === 'Pending' ? definition.unknownResultMessage : definition.failureFallback
  }

  async function runAction(definition: PendingOrderActionDefinition): Promise<void> {
    const { action, callApi, successMessage, failureFallback } = definition
    const actionContextVersion = contextVersion
    activeAction.value = action
    actionErrorMessage.value = ''
    let failureMessage = ''
    let isResultUnknown = false
    try {
      await callApi(orderId.value)
      if (actionContextVersion !== contextVersion) return
      ElMessage.success(successMessage)
    } catch (error) {
      if (actionContextVersion !== contextVersion) return
      isResultUnknown = isUnknownResult(error)
      failureMessage = toActionErrorMessage(error, failureFallback)
    }
    await fetchDetail('refresh')
    if (actionContextVersion !== contextVersion) return
    // 失敗訊息必須在重新查詢之後才設定，否則會被載入流程清掉（EventDetailPage 曾踩過同一個順序問題）。
    actionErrorMessage.value = isResultUnknown ? resolveUnknownResult(definition) : failureMessage
    activeAction.value = null
  }

  function confirmPayment(): Promise<void> {
    return runAction({
      action: 'confirm',
      callApi: confirmOrder,
      successMessage: '付款成功，票券已出票',
      failureFallback: '確認付款失敗',
      targetStatus: 'Paid',
      unknownResultMessage: PAYMENT_UNKNOWN_MESSAGE,
    })
  }

  async function cancelPendingOrder(): Promise<void> {
    const actionContextVersion = contextVersion
    try {
      // 按鈕文字刻意不用「確定／取消」：在「取消訂單？」語境下「取消」按鈕語意含糊（design.md 決策 5）。
      await ElMessageBox.confirm('取消後座位將釋出，且無法復原。', '取消訂單？', {
        confirmButtonText: '取消訂單',
        cancelButtonText: '保留訂單',
        confirmButtonType: 'danger',
        type: 'warning',
      })
    } catch (reason) {
      if (isUserDismissal(reason)) return
      throw reason
    }
    // 對話框關閉動畫期間訂單可能已轉為不可操作。
    if (actionContextVersion !== contextVersion || !canAct.value) return
    await runAction({
      action: 'cancel',
      callApi: cancelOrder,
      successMessage: '訂單已取消',
      failureFallback: '取消訂單失敗',
      targetStatus: 'Cancelled',
      unknownResultMessage: CANCEL_UNKNOWN_MESSAGE,
    })
  }

  function refreshOrder(): Promise<void> {
    actionErrorMessage.value = ''
    return fetchDetail('refresh')
  }

  function cancelExpiryRefetch(): void {
    if (expiryRefetchTimer !== null) window.clearTimeout(expiryRefetchTimer)
    expiryRefetchTimer = null
    isExpiryDelayOver.value = false
  }

  function discardInFlightWork(): void {
    cancelExpiryRefetch()
    contextVersion += 1
    detailRequestVersion += 1
    ElMessageBox.close()
  }

  watch(
    () => route.params.id,
    (id) => {
      if (route.name !== routeName || typeof id !== 'string' || id === orderId.value) return
      discardInFlightWork()
      orderId.value = id
      activeAction.value = null
      hasRefetchedAfterExpiry = false
      hasRefreshFailed.value = false
      isRefreshing.value = false
      loadErrorMessage.value = ''
      actionErrorMessage.value = ''
      void fetchDetail('initial')
    },
  )

  // 條件含訂單 Id：兩筆訂單期限相同時也要重新起算，不依賴「切換時明細先清空」讓到期旗標先回到 false。
  watch([orderId, isHoldExpired], ([, isExpired]) => {
    cancelExpiryRefetch()
    if (!isExpired || hasRefetchedAfterExpiry) return
    expiryRefetchTimer = window.setTimeout(() => {
      isExpiryDelayOver.value = true
    }, EXPIRY_REFETCH_DELAY_MS)
  })

  // 送出查詢時才記為已查：延遲期間買家開始操作時，要等操作結束後仍能查這一次。
  // 手動重新整理只在 canAct 為 false 時出現，不需另外判斷 isRefreshing。
  watch(
    () => isExpiryDelayOver.value && canAct.value && activeAction.value === null,
    (canRefetch) => {
      if (!canRefetch || hasRefetchedAfterExpiry) return
      hasRefetchedAfterExpiry = true
      void fetchDetail('refresh')
    },
  )

  // 訂單已不能操作時，開啟中的取消對話框不能留著讓買家依過時狀態送出。
  watch(canAct, (isActionable) => {
    if (!isActionable) ElMessageBox.close()
  })

  onBeforeUnmount(discardInFlightWork)

  void fetchDetail('initial')

  return {
    orderId,
    order,
    isInitialLoading,
    isRefreshing,
    hasRefreshFailed,
    loadErrorMessage,
    actionErrorMessage,
    activeAction,
    canAct,
    canShowHeldUntil,
    holdRemainingText,
    isHoldExpired,
    confirmPayment,
    cancelPendingOrder,
    refreshOrder,
  }
}
