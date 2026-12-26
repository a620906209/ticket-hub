<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { getMyOrders } from '../../api/orders'
import type { MyOrderSummary } from '../../types/apiResponses'
import HoldCountdown from '../../components/HoldCountdown.vue'
import OrderStatusTag from '../../components/OrderStatusTag.vue'
import { formatCurrency } from '../../utils/currency'
import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'
import { toErrorMessage } from '../../utils/errors'

const orders = ref<MyOrderSummary[]>([])
const loading = ref(false)
const errorMessage = ref('')

function isPending(order: MyOrderSummary): boolean {
  return order.status === 'Pending'
}

const currentPage = ref(1)
const loadedPage = ref(1)
const pageSize = ref(20)
const totalCount = ref(0)
let latestRequestSequence = 0

// 換頁、重新整理共用：以遞增序號丟棄過期回應；空頁且 totalCount > 0 時只重試一次改請求最後一頁；
// 失敗時頁碼退回上一個成功載入的頁，避免分頁元件與列表內容不一致（order-list-pagination design.md 決策 7）。
async function loadPage(page: number): Promise<void> {
  const requestSequence = ++latestRequestSequence
  loading.value = true
  errorMessage.value = ''
  try {
    let result = await getMyOrders(page)
    if (requestSequence !== latestRequestSequence) {
      return
    }
    let resolvedPage = page
    if (result.items.length === 0 && result.totalCount > 0) {
      resolvedPage = Math.ceil(result.totalCount / result.pageSize)
      result = await getMyOrders(resolvedPage)
      if (requestSequence !== latestRequestSequence) {
        return
      }
    }
    orders.value = result.items
    pageSize.value = result.pageSize
    totalCount.value = result.totalCount
    loadedPage.value = resolvedPage
    currentPage.value = resolvedPage
  } catch (error) {
    if (requestSequence !== latestRequestSequence) {
      return
    }
    errorMessage.value = toErrorMessage(error, '載入訂單列表失敗')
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

function reloadCurrentPage(): Promise<void> {
  return loadPage(currentPage.value)
}

onMounted(reloadCurrentPage)
</script>

<template>
  <div class="my-orders-page">
    <div class="header">
      <h1>我的訂單</h1>
      <el-button :loading="loading" @click="reloadCurrentPage">重新整理</el-button>
    </div>

    <el-alert v-if="errorMessage" :title="errorMessage" type="error" show-icon style="margin-bottom: 16px" />

    <div v-if="orders.length > 0" v-loading="loading">
      <!-- list-style: none 在 Safari 會移除清單語意 -->
      <ul class="order-list" role="list">
        <li v-for="order in orders" :key="order.id" class="order-card">
          <div class="order-card-header">
            <h2 :id="`order-title-${order.id}`" class="order-card-title">{{ order.eventTitle }}</h2>
            <OrderStatusTag :status="order.status" />
          </div>
          <dl class="order-card-info">
            <div>
              <dt>活動時間</dt>
              <dd>{{ formatDateTimeWithWeekday(order.eventStartAtUtc) }}</dd>
            </div>
            <div>
              <dt>張數</dt>
              <dd>{{ order.ticketCount }} 張</dd>
            </div>
            <div>
              <dt>金額</dt>
              <dd>{{ formatCurrency(order.totalAmount) }}</dd>
            </div>
            <div>
              <dt>下單時間</dt>
              <dd :id="`order-created-${order.id}`">{{ formatDateTimeWithWeekday(order.createdAtUtc) }}</dd>
            </div>
          </dl>
          <div v-if="isPending(order)" class="order-card-hold">
            <span class="order-card-held-until">保留至 {{ formatDateTimeWithWeekday(order.heldUntilUtc) }}</span>
            <HoldCountdown :held-until-utc="order.heldUntilUtc" />
          </div>
          <!-- 用連結而非 el-button：這是換頁，要能開新分頁；只套按鈕外觀 -->
          <router-link
            :to="`/orders/${order.id}`"
            :aria-describedby="`order-title-${order.id} order-created-${order.id}`"
            class="el-button el-button--large order-card-link"
            :class="{ 'el-button--primary': isPending(order) }"
          >{{ isPending(order) ? '前往付款' : '查看明細' }}</router-link>
        </li>
      </ul>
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

    <el-empty v-if="orders.length === 0 && !loading && !errorMessage" description="目前沒有訂單" />
  </div>
</template>

<style scoped>
.my-orders-page {
  max-width: 800px;
  margin: 64px auto;
  padding: 0 16px;
}

.order-list {
  display: grid;
  gap: 16px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.order-card {
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 4px;
}

.order-card-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
}

.order-card-header .el-tag {
  flex-shrink: 0;
}

.order-card-title {
  min-width: 0;
  margin: 0;
  font-size: 18px;
  overflow-wrap: anywhere;
}

.order-card-info {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(280px, 100%), 1fr));
  gap: 4px 16px;
  margin: 12px 0;
}

.order-card-info div {
  display: flex;
  gap: 8px;
}

.order-card-info dt {
  flex: 0 0 4em;
  color: var(--color-text-secondary);
}

.order-card-info dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}

.order-card-hold {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  margin-bottom: 12px;
}

.order-card-link {
  text-decoration: none;
}

.pagination {
  margin-top: 16px;
  justify-content: flex-end;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
