<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { getAdminSeatMaps } from '../../api/seatMaps'
import type { AdminSeatMapSummary } from '../../types/apiResponses'
import { toErrorMessage } from '../../utils/errors'
import { formatSeatMapLabel } from '../../utils/seatMapLabel'
import { useRetryFocus } from '../../composables/useRetryFocus'

const seatMaps = ref<AdminSeatMapSummary[]>([])
const hasLoaded = ref(false)
const loading = ref(false)
const listError = ref('')

const currentPage = ref(1)
const loadedPage = ref(1)
const pageSize = ref(20)
const totalCount = ref(0)
let latestRequestSequence = 0

// 以遞增序號丟棄過期回應；失敗時頁碼退回上一個成功載入的頁，避免分頁元件與表格內容不一致。
async function loadPage(page: number): Promise<void> {
  const requestSequence = ++latestRequestSequence
  loading.value = true
  listError.value = ''
  try {
    const result = await getAdminSeatMaps(page)
    if (requestSequence !== latestRequestSequence) return
    hasLoaded.value = true
    seatMaps.value = result.items
    pageSize.value = result.pageSize
    totalCount.value = result.totalCount
    loadedPage.value = page
    currentPage.value = page
  } catch (error) {
    if (requestSequence !== latestRequestSequence) return
    listError.value = toErrorMessage(error, '載入座位圖清單失敗')
    currentPage.value = loadedPage.value
  } finally {
    if (requestSequence === latestRequestSequence) loading.value = false
  }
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
    () => loadPage(currentPage.value),
    () => pageRef.value?.querySelector<HTMLElement>('.seatmap-retry, .seatmap-list'),
  )
}
</script>

<template>
  <div ref="pageRef" class="seat-map-management-page">
    <h1>座位圖管理</h1>

    <div v-if="listError" class="list-error">
      <el-alert :title="listError" type="error" :closable="false" show-icon />
      <el-button class="seatmap-retry" @click="retryList">重試</el-button>
    </div>

    <div class="seatmap-list" role="group" aria-label="座位圖清單" tabindex="-1">
      <el-table v-loading="loading" :data="seatMaps" row-key="id">
        <template #empty>
          <span v-if="isEmpty">目前沒有座位圖。</span>
          <span v-else />
        </template>
        <el-table-column label="場館" min-width="180">
          <template #default="{ row }"><span class="wrap">{{ row.venueName }}</span></template>
        </el-table-column>
        <el-table-column label="座位圖" min-width="180">
          <template #default="{ row }">{{ formatSeatMapLabel(row.ordinal, row.seatCount) }}</template>
        </el-table-column>
        <el-table-column label="沒有排的座位" min-width="120">
          <template #default="{ row }">{{ row.seatsWithoutRowCount.toLocaleString('en-US') }}</template>
        </el-table-column>
        <el-table-column label="狀態" min-width="200">
          <template #default="{ row }">
            <el-tag v-if="row.isUsedByEvents" type="warning">活動使用中，只能設定排</el-tag>
            <el-tag v-else type="success">未使用，可編輯</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="操作" width="90">
          <template #default="{ row }">
            <router-link
              :to="{ name: 'platform-seat-map-edit', params: { seatMapId: row.id } }"
              :aria-label="`編輯 ${row.venueName} ${formatSeatMapLabel(row.ordinal, row.seatCount)}`"
            >
              編輯
            </router-link>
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
  </div>
</template>

<style scoped>
.list-error {
  margin-bottom: 16px;
}
.seatmap-retry {
  margin-top: 8px;
}
.wrap {
  overflow-wrap: anywhere;
}
.pagination {
  margin-top: 16px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
</style>
