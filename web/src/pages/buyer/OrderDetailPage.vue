<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue'
import { getTicketQrCodeBlob } from '../../api/orders'
import OrderStatusTag from '../../components/OrderStatusTag.vue'
import TicketStatusTag from '../../components/TicketStatusTag.vue'
import { usePendingOrderActions } from '../../composables/usePendingOrderActions'
import type { MyOrderItem } from '../../types/apiResponses'
import { formatCurrency } from '../../utils/currency'
import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'
import { toErrorMessage } from '../../utils/errors'

const {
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
} = usePendingOrderActions()

const qrErrorMessage = ref('')
const activeQrUrl = ref<string | null>(null)
const activeTicketId = ref<string | null>(null)
let qrRequestVersion = 0

// 後端保證分區與號碼同時為 null（純計數項目）或同時有值，這裡只需判斷其中一欄。
function formatSeatLabel(item: MyOrderItem): string {
  return item.seatZoneCode == null ? '—' : `${item.seatZoneCode}-${item.seatNumber}`
}

function canShowQrCode(status: string): boolean {
  return status === 'Issued' || status === 'Redeemed'
}

function revokeActiveQrUrl(): void {
  if (activeQrUrl.value) {
    URL.revokeObjectURL(activeQrUrl.value)
    activeQrUrl.value = null
  }
  activeTicketId.value = null
}

async function showQrCode(ticketId: string): Promise<void> {
  const requestVersion = ++qrRequestVersion
  revokeActiveQrUrl()
  qrErrorMessage.value = ''
  try {
    const blob = await getTicketQrCodeBlob(ticketId)
    if (requestVersion !== qrRequestVersion) {
      return
    }
    activeTicketId.value = ticketId
    activeQrUrl.value = URL.createObjectURL(blob)
  } catch (error) {
    if (requestVersion === qrRequestVersion) {
      qrErrorMessage.value = toErrorMessage(error, '載入 QR Code 失敗')
    }
  }
}

function discardQrCode(): void {
  qrRequestVersion += 1
  qrErrorMessage.value = ''
  revokeActiveQrUrl()
}

watch(orderId, discardQrCode)
onBeforeUnmount(discardQrCode)
</script>

<template>
  <div v-loading="isInitialLoading" class="order-detail-page">
    <h1>訂單明細</h1>
    <el-alert v-if="loadErrorMessage" :title="loadErrorMessage" type="error" show-icon class="page-alert" />

    <template v-if="order">
      <dl class="order-info">
        <div>
          <dt>活動</dt>
          <dd>{{ order.eventTitle }}</dd>
        </div>
        <div>
          <dt>活動時間</dt>
          <dd>{{ formatDateTimeWithWeekday(order.eventStartAtUtc) }}</dd>
        </div>
        <div>
          <dt>狀態</dt>
          <dd><OrderStatusTag :status="order.status" /></dd>
        </div>
        <div>
          <dt>下單時間</dt>
          <dd>{{ formatDateTimeWithWeekday(order.createdAtUtc) }}</dd>
        </div>
        <div>
          <dt>訂單金額</dt>
          <dd>{{ formatCurrency(order.totalAmount) }}</dd>
        </div>
        <div>
          <dt>訂單編號</dt>
          <dd>{{ order.id }}</dd>
        </div>
      </dl>
      <!-- 不用 el-alert：它帶 role="alert"，內容每秒改變會讓螢幕閱讀器反覆朗讀 -->
      <div v-if="canShowHeldUntil" class="payment-reminder">
        <p class="payment-reminder-title">{{ isHoldExpired ? '付款期限已到' : '請在期限內完成付款' }}</p>
        <p v-if="!isHoldExpired">
          剩餘時間 <span role="timer" class="payment-reminder-remaining">{{ holdRemainingText }}</span>
        </p>
        <p>保留至 {{ formatDateTimeWithWeekday(order.heldUntilUtc) }}</p>
      </div>

      <el-alert v-if="actionErrorMessage" :title="actionErrorMessage" type="error" show-icon class="page-alert" />
      <el-alert v-if="qrErrorMessage" :title="qrErrorMessage" type="error" show-icon class="page-alert" />

      <div v-if="canAct" class="order-actions">
        <el-button
          type="primary"
          :loading="activeAction === 'confirm'"
          :disabled="activeAction !== null"
          @click="confirmPayment"
        >
          確認付款
        </el-button>
        <el-button
          :loading="activeAction === 'cancel'"
          :disabled="activeAction !== null"
          @click="cancelPendingOrder"
        >
          取消訂單
        </el-button>
      </div>
      <el-button v-if="hasRefreshFailed" :loading="isRefreshing" @click="refreshOrder">重新整理</el-button>

      <section v-for="item in order.items" :key="item.id" class="order-item">
        <h2>訂單項目</h2>
        <p>票種：{{ item.ticketTypeName ?? '—' }}</p>
        <p>座位：{{ formatSeatLabel(item) }}</p>
        <p>數量：{{ item.quantity }}</p>
        <p>單價：{{ formatCurrency(item.unitPrice) }}</p>
        <template v-if="item.tickets.length === 0">
          <p>尚未出票</p>
        </template>
        <ul v-else class="ticket-list">
          <li v-for="ticket in item.tickets" :key="ticket.id">
            <span>票券狀態：<TicketStatusTag :status="ticket.status" /></span>
            <!-- 現場相機不可用時，核銷頁只能手動輸入 Ticket ID，買家必須能看到並出示這個值 -->
            <p class="ticket-id">Ticket ID：{{ ticket.id }}</p>
            <template v-if="canShowQrCode(ticket.status)">
              <el-button text type="primary" @click="showQrCode(ticket.id)">查看 QR Code</el-button>
              <img
                v-if="activeTicketId === ticket.id && activeQrUrl"
                :src="activeQrUrl"
                alt="票券 QR Code"
                class="qr-code"
              />
            </template>
          </li>
        </ul>
      </section>
    </template>

    <template v-else-if="!isInitialLoading && loadErrorMessage">
      <router-link to="/orders">返回我的訂單</router-link>
    </template>
  </div>
</template>

<style scoped>
.order-detail-page {
  max-width: 800px;
  margin: 64px auto;
  padding: 0 16px;
}

.page-alert {
  margin-bottom: 16px;
}

.order-info {
  display: grid;
  gap: 8px;
  margin: 16px 0;
}

.order-info div {
  display: flex;
  gap: 12px;
}

.order-info dt {
  flex: 0 0 4em;
  color: var(--color-text-secondary);
}

.order-info dd {
  min-width: 0;
  margin: 0;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.payment-reminder {
  margin: 16px 0;
  padding: 12px 16px;
  border: 1px solid var(--el-color-warning-light-5);
  border-radius: 4px;
  background-color: var(--el-color-warning-light-9);
  color: var(--color-text);
}

.payment-reminder p {
  margin: 4px 0;
}

.payment-reminder-title {
  font-weight: 600;
}

/* 等寬數字：每秒更新時文字寬度不跳動 */
.payment-reminder-remaining {
  font-size: 20px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.order-actions {
  margin-top: 16px;
}

.order-item {
  margin-top: 24px;
  padding-top: 16px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.ticket-list {
  padding-left: 20px;
}

.ticket-id {
  margin: 4px 0;
  word-break: break-all;
}

.qr-code {
  display: block;
  width: 240px;
  max-width: 100%;
  margin-top: 12px;
}
</style>
