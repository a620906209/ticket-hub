<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { isSeatModified, listZones, removeSeats, updateSeat, type DraftSeat, type SeatMapDraft } from '../../utils/seatMapEdit'

const PAGE_SIZE = 100

const props = defineProps<{ draft: SeatMapDraft; isUsedByEvents: boolean; disabled: boolean }>()
const emit = defineEmits<{ change: [draft: SeatMapDraft] }>()

const zoneFilter = ref('')
const requestedPage = ref(1)
const editingKey = ref<string | null>(null)

const zones = computed(() => listZones(props.draft).filter((zone) => zone.trim()))

// 正在輸入的列即使已不符合篩選也要保留，否則改分區代碼時打第一個字該列就消失
const filteredSeats = computed(() =>
  zoneFilter.value
    ? props.draft.seats.filter((seat) => seat.zoneCode === zoneFilter.value || seat.key === editingKey.value)
    : props.draft.seats,
)
const currentPage = computed(() => Math.min(requestedPage.value, Math.max(1, Math.ceil(filteredSeats.value.length / PAGE_SIZE))))
const pageSeats = computed(() => filteredSeats.value.slice((currentPage.value - 1) * PAGE_SIZE, currentPage.value * PAGE_SIZE))

watch([zones, editingKey], () => {
  if (zoneFilter.value && editingKey.value === null && !zones.value.includes(zoneFilter.value)) zoneFilter.value = ''
})

watch(zoneFilter, () => {
  requestedPage.value = 1
})

function update(key: string, field: 'zoneCode' | 'seatNumber' | 'rowLabel', value: string): void {
  emit('change', updateSeat(props.draft, key, { [field]: value }))
}

function remove(key: string): void {
  editingKey.value = null
  emit('change', removeSeats(props.draft, new Set([key])))
}

function handleFocusOut(event: FocusEvent, key: string): void {
  // 焦點仍在同一列內（例如移到刪除按鈕）時不解除保留
  const next = event.relatedTarget as HTMLElement | null
  if (next?.dataset.seat !== key && editingKey.value === key) editingKey.value = null
}

const canEditRow = (seat: DraftSeat): boolean => !seat.original?.isRowLocked
</script>

<template>
  <section class="seat-list" aria-labelledby="seat-list-heading">
    <h2 id="seat-list-heading">座位</h2>
    <el-select v-model="zoneFilter" class="zone-filter" aria-label="依分區篩選" placeholder="全部分區">
      <el-option label="全部分區" value="" />
      <el-option v-for="zone in zones" :key="zone" :label="zone" :value="zone" />
    </el-select>

    <el-table :data="pageSeats" row-key="key" class="seat-table">
      <el-table-column label="分區" min-width="100">
        <template #default="{ row }">
          <span v-if="isUsedByEvents" class="wrap">{{ row.zoneCode }}</span>
          <el-input
            v-else
            :model-value="row.zoneCode"
            :data-seat="row.key"
            aria-label="分區代碼"
            :disabled="disabled"
            @update:model-value="update(row.key, 'zoneCode', $event)"
            @focusin="editingKey = row.key"
            @focusout="handleFocusOut($event, row.key)"
          />
        </template>
      </el-table-column>
      <el-table-column label="座位編號" min-width="100">
        <template #default="{ row }">
          <span v-if="isUsedByEvents" class="wrap">{{ row.seatNumber }}</span>
          <el-input
            v-else
            :model-value="row.seatNumber"
            :data-seat="row.key"
            aria-label="座位編號"
            :disabled="disabled"
            @update:model-value="update(row.key, 'seatNumber', $event)"
            @focusin="editingKey = row.key"
            @focusout="handleFocusOut($event, row.key)"
          />
        </template>
      </el-table-column>
      <el-table-column label="排" min-width="90">
        <template #default="{ row }">
          <el-input
            v-if="canEditRow(row)"
            :model-value="row.rowLabel"
            :data-seat="row.key"
            aria-label="排"
            :disabled="disabled"
            @update:model-value="update(row.key, 'rowLabel', $event)"
            @focusin="editingKey = row.key"
            @focusout="handleFocusOut($event, row.key)"
          />
          <span v-else class="wrap">{{ row.rowLabel }}</span>
        </template>
      </el-table-column>
      <el-table-column label="狀態" width="90">
        <template #default="{ row }">
          <el-tag v-if="row.original?.isRowLocked" type="info">已有訂單</el-tag>
          <el-tag v-else-if="row.original === null" type="success">新增</el-tag>
          <el-tag v-else-if="isSeatModified(row)" type="warning">已修改</el-tag>
        </template>
      </el-table-column>
      <el-table-column v-if="!isUsedByEvents" label="操作" width="80">
        <template #default="{ row }">
          <el-button
            link
            type="danger"
            :data-seat="row.key"
            :aria-label="`刪除 ${row.zoneCode} 區 ${row.seatNumber} 號`"
            :disabled="disabled"
            @click="remove(row.key)"
            @focusout="handleFocusOut($event, row.key)"
          >
            刪除
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-pagination
      v-if="filteredSeats.length > PAGE_SIZE"
      class="seat-pagination"
      layout="total, prev, pager, next"
      :total="filteredSeats.length"
      :page-size="PAGE_SIZE"
      :current-page="currentPage"
      @update:current-page="requestedPage = $event"
    />
  </section>
</template>

<style scoped>
h2 {
  margin: 0 0 8px;
  font-size: 1.1rem;
}
.zone-filter {
  width: min(240px, 100%);
  margin-bottom: 8px;
}
.wrap {
  overflow-wrap: anywhere;
}
.seat-pagination {
  margin-top: 16px;
  flex-wrap: wrap;
  justify-content: flex-end;
}
</style>
