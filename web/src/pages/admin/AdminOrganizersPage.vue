<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { approveOrganizer, getPendingOrganizers, rejectOrganizer } from '../../api/organizers'
import type { PendingOrganizer } from '../../types/apiResponses'
import { isUnknownResult, toErrorMessage } from '../../utils/errors'

const organizers = ref<PendingOrganizer[]>([])
const loading = ref(false)
const error = ref('')
// 可同時審核多筆，每一列要等自己的審核結束才恢復可按
const actingIds = ref(new Set<string>())
let latestRequestSequence = 0
let latestLoad: Promise<boolean> = Promise.resolve(true)

// 回傳清單是否已更新：審核結果不明時，提示內容取決於畫面上是不是最新清單。
async function fetchPending(): Promise<boolean> {
  const requestSequence = ++latestRequestSequence
  loading.value = true
  error.value = ''
  try {
    const pendingOrganizers = await getPendingOrganizers()
    // 被較新的查詢取代時，清單是否更新成功由較新的那次決定
    if (requestSequence !== latestRequestSequence) return latestLoad
    organizers.value = pendingOrganizers
    return true
  } catch (loadError) {
    if (requestSequence !== latestRequestSequence) return latestLoad
    error.value = toErrorMessage(loadError, '載入待審核主辦方清單失敗')
    return false
  } finally {
    if (requestSequence === latestRequestSequence) loading.value = false
  }
}

function loadPending(): Promise<boolean> {
  latestLoad = fetchPending()
  return latestLoad
}

onMounted(loadPending)

// 結果不明時以最新清單為準；已處理的申請後端回 409，再審核一次不會重複生效。
async function handleActionFailure(actError: unknown, fallback: string): Promise<void> {
  if (!isUnknownResult(actError)) {
    ElMessage.error(toErrorMessage(actError, fallback))
    return
  }
  const isListRefreshed = await loadPending()
  ElMessage.warning(
    isListRefreshed
      ? '未收到審核結果，請依最新清單確認；申請仍在清單中時可再審核一次。'
      : '未收到審核結果，待審核清單也更新失敗。請重新整理頁面，確認申請是否仍在清單中再決定是否重新審核。',
  )
}

async function handleApprove(organizer: PendingOrganizer): Promise<void> {
  actingIds.value.add(organizer.id)
  try {
    await approveOrganizer(organizer.id)
    ElMessage.success('已核准')
    await loadPending()
  } catch (actError) {
    await handleActionFailure(actError, '核准失敗')
  } finally {
    actingIds.value.delete(organizer.id)
  }
}

async function handleReject(organizer: PendingOrganizer): Promise<void> {
  actingIds.value.add(organizer.id)
  try {
    await rejectOrganizer(organizer.id)
    ElMessage.success('已駁回')
    await loadPending()
  } catch (actError) {
    await handleActionFailure(actError, '駁回失敗')
  } finally {
    actingIds.value.delete(organizer.id)
  }
}
</script>

<template>
  <div class="admin-organizers-page">
    <h1>主辦方審核</h1>
    <el-alert v-if="error" :title="error" type="error" show-icon style="margin-bottom: 16px" />

    <el-skeleton v-if="loading" :rows="3" animated />

    <template v-else>
      <p v-if="organizers.length === 0" class="empty-state">目前沒有待審核的主辦方申請。</p>

      <el-table v-else :data="organizers">
        <el-table-column prop="name" label="主辦方名稱" />
        <el-table-column prop="createdByDisplayName" label="申請人" />
        <el-table-column label="操作">
          <template #default="{ row }">
            <el-button type="primary" size="small" :loading="actingIds.has(row.id)" @click="handleApprove(row)">核准</el-button>
            <el-button type="danger" size="small" :loading="actingIds.has(row.id)" @click="handleReject(row)">駁回</el-button>
          </template>
        </el-table-column>
      </el-table>
    </template>
  </div>
</template>

<style scoped>
.empty-state {
  color: var(--el-text-color-secondary);
}
</style>
