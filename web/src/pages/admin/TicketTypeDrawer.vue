<script setup lang="ts">
import { computed, reactive, ref, shallowRef, watch } from 'vue'
import { ElMessage, type FormInstance } from 'element-plus'
import { createTicketType, getSeatMapById } from '../../api/admin'
import { getTicketTypes } from '../../api/events'
import type { AdminEventSummary, TicketType } from '../../types/apiResponses'
import { buildSeatZones, markCreatedZones, type SeatZone } from '../../utils/seatMapZones'
import { formatCurrency } from '../../utils/currency'
import { isUnknownResult, toErrorMessage } from '../../utils/errors'
import { positiveNumberRule, requiredPositiveIntegerRule, requiredRule } from '../../utils/validators'

const props = defineProps<{
  modelValue: boolean
  event: Pick<AdminEventSummary, 'id' | 'title' | 'venueId' | 'seatMapId'> | null
  /** 由頁面提供：清除該活動的票種快取後重新查詢，讓列表展開列與抽屜使用同一份結果 */
  reloadTicketTypes: (eventId: string) => Promise<TicketType[]>
}>()
defineEmits<{ 'update:modelValue': [value: boolean] }>()

const formRef = ref<FormInstance>()
const form = reactive(createEmptyForm())
// 票種名稱不做前端驗證，交由後端（event-management）
const rules = {
  zoneCode: [requiredRule('請選擇分區')],
  price: [{ required: true, ...positiveNumberRule('請輸入票價') }],
  availableQuantity: [requiredPositiveIntegerRule('可售總量須為大於 0 的整數')],
}

function createEmptyForm() {
  return { requiresSeat: true, zoneCode: '', ticketName: '', price: undefined as number | undefined, availableQuantity: undefined as number | undefined }
}

// 只保存彙整後的分區；座位圖最多 5 萬席，不放進響應式狀態
const zones = shallowRef<SeatZone[] | null>(null)
const isLoading = ref(false)
const loadError = ref('')
const isSubmitting = ref(false)
const submitError = ref('')
const unknownResultMessage = ref('')
// 關閉或切換活動後抵達的回應一律捨棄
let requestSequence = 0

async function loadZones(): Promise<void> {
  const event = props.event
  if (!event) return
  const sequence = ++requestSequence
  isLoading.value = true
  loadError.value = ''
  zones.value = null
  try {
    // 任一查詢失敗就不可送出，否則會把已建立的分區誤判為可選
    const [seatMap, ticketTypes] = await Promise.all([getSeatMapById(event.venueId, event.seatMapId), getTicketTypes(event.id)])
    if (sequence !== requestSequence) return
    zones.value = buildSeatZones(seatMap.seats, ticketTypes)
  } catch (error) {
    if (sequence !== requestSequence) return
    loadError.value = toErrorMessage(error, '載入分區與票種失敗')
  } finally {
    if (sequence === requestSequence) {
      isLoading.value = false
    }
  }
}

function applyTicketTypes(ticketTypes: readonly TicketType[]): void {
  zones.value = markCreatedZones(zones.value ?? [], ticketTypes)
  // 已選的分區若已建立，不可再次送出
  if (zones.value.some((zone) => zone.zoneCode === form.zoneCode && zone.createdPrices.length > 0)) {
    form.zoneCode = ''
  }
}

async function requeryTicketTypes(eventId: string): Promise<void> {
  const sequence = ++requestSequence
  isLoading.value = true
  loadError.value = ''
  try {
    const ticketTypes = await props.reloadTicketTypes(eventId)
    if (sequence !== requestSequence) return
    applyTicketTypes(ticketTypes)
  } catch (error) {
    if (sequence !== requestSequence) return
    loadError.value = toErrorMessage(error, '載入票種清單失敗')
  } finally {
    if (sequence === requestSequence) {
      isLoading.value = false
    }
  }
}

// 首次載入失敗時重載分區與票種；之後的失敗只重新查詢票種，保留已輸入的內容
function retryLoad(): void {
  if (zones.value && props.event) {
    void requeryTicketTypes(props.event.id)
    return
  }
  void loadZones()
}

// 每次開啟重新查詢，不使用列表展開時的快取
watch(
  () => [props.modelValue, props.event?.id] as const,
  ([isOpen]) => {
    if (!isOpen) {
      requestSequence++
      return
    }
    resetForm()
    submitError.value = ''
    unknownResultMessage.value = ''
    void loadZones()
  },
  { immediate: true },
)

const noZoneReason = computed(() => {
  if (!zones.value) return ''
  if (zones.value.length === 0) return '此座位圖沒有座位'
  return zones.value.every((zone) => zone.createdPrices.length > 0) ? '所有分區都已建立票種' : ''
})

function resetForm(): void {
  Object.assign(form, createEmptyForm())
  formRef.value?.clearValidate()
}

// 切換模式時清空另一模式的欄位，不隨表單送出殘留值
function handleRequiresSeatChange(): void {
  if (form.requiresSeat) {
    form.ticketName = ''
    form.availableQuantity = undefined
  } else {
    form.zoneCode = ''
  }
  formRef.value?.clearValidate()
}

const canSubmit = computed(
  () => zones.value !== null && !isLoading.value && !loadError.value && !(form.requiresSeat && noZoneReason.value),
)

async function handleSubmit(): Promise<void> {
  // Enter 鍵送出不經過按鈕的 disabled，需在這裡再擋一次
  if (!canSubmit.value || isSubmitting.value) return
  const event = props.event
  if (!event) return
  submitError.value = ''
  // 驗證是非同步的，先鎖住才能擋掉期間的重複送出
  isSubmitting.value = true
  try {
    const isValid = await formRef.value?.validate().catch(() => false)
    if (!isValid) return
    // 提示要保留到真正再次送出：被前端驗證擋下時，前一筆仍可能已建立
    unknownResultMessage.value = ''
    const { requiresSeat, price, availableQuantity } = form
    const zoneCode = requiresSeat ? form.zoneCode : form.ticketName
    await createTicketType(event.id, zoneCode, price as number, requiresSeat, requiresSeat ? undefined : availableQuantity)
    ElMessage.success('票種建立成功')
    // 重新查詢可能失敗，先以建立成功的內容標記分區
    if (requiresSeat) {
      zones.value = (zones.value ?? []).map((zone) =>
        zone.zoneCode === zoneCode ? { ...zone, createdPrices: [...zone.createdPrices, price as number] } : zone,
      )
    }
    resetForm()
    form.requiresSeat = requiresSeat
  } catch (error) {
    if (!isUnknownResult(error)) {
      submitError.value = toErrorMessage(error, '建立票種失敗')
      return
    }
    unknownResultMessage.value = '未收到建立結果，票種可能已建立，請先查看該活動的票種清單再重試'
  } finally {
    isSubmitting.value = false
  }
  // 重新查詢不屬於送出中：此時可關閉抽屜，列表仍由 reloadTicketTypes 更新
  await requeryTicketTypes(event.id)
}

function handleBeforeClose(done: () => void): void {
  if (!isSubmitting.value) done()
}
</script>

<template>
  <el-drawer
    :model-value="modelValue"
    title="建立票種"
    size="min(480px, 100%)"
    :before-close="handleBeforeClose"
    @update:model-value="$emit('update:modelValue', $event)"
  >
    <p class="event-name">{{ event?.title }}</p>
    <el-alert v-if="unknownResultMessage" :title="unknownResultMessage" type="warning" show-icon :closable="false" class="notice" />
    <el-alert v-if="submitError" :title="submitError" type="error" show-icon :closable="false" class="notice" />
    <div v-if="loadError" class="load-error">
      <el-alert :title="loadError" type="error" show-icon :closable="false" />
      <el-button @click="retryLoad">重試</el-button>
    </div>
    <div v-loading="isLoading">
      <el-form ref="formRef" :model="form" :rules="rules" label-position="top" @submit.prevent="handleSubmit">
        <el-form-item label="是否綁座位">
          <el-switch v-model="form.requiresSeat" @change="handleRequiresSeatChange" />
        </el-form-item>
        <el-form-item v-if="form.requiresSeat" label="分區" prop="zoneCode">
          <p v-if="noZoneReason" class="hint">{{ noZoneReason }}</p>
          <!-- 不把規則改成 change 觸發：建立成功後清空分區也會觸發，會誤顯示「請選擇分區」 -->
          <el-radio-group v-model="form.zoneCode" class="zone-group" @change="formRef?.clearValidate('zoneCode')">
            <el-radio
              v-for="zone in zones ?? []"
              :key="zone.zoneCode"
              :value="zone.zoneCode"
              :disabled="zone.createdPrices.length > 0"
              border
              class="zone-option"
            >
              <span>{{ zone.zoneCode }} · {{ zone.seatCount }} 席</span>
              <span v-if="zone.createdPrices.length > 0" class="zone-created">
                已建立 {{ zone.createdPrices.map(formatCurrency).join('、') }}
              </span>
            </el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item v-else label="票種名稱">
          <el-input v-model="form.ticketName" />
        </el-form-item>
        <el-form-item label="票價" prop="price">
          <span class="currency-prefix">NT$</span>
          <el-input-number v-model="form.price" :step="0.01" :precision="2" />
        </el-form-item>
        <el-form-item v-if="!form.requiresSeat" label="可售總量" prop="availableQuantity">
          <!-- 不設 :min，0 與負數須顯示驗證錯誤而非被元件夾回 1 -->
          <el-input-number v-model="form.availableQuantity" :step="1" :precision="0" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" native-type="submit" :loading="isSubmitting" :disabled="!canSubmit">建立</el-button>
        </el-form-item>
      </el-form>
    </div>
  </el-drawer>
</template>

<style scoped>
.event-name {
  margin: 0 0 16px;
  font-weight: 700;
  overflow-wrap: anywhere;
}
.load-error {
  display: grid;
  gap: 8px;
  justify-items: start;
  margin-bottom: 16px;
}
.notice {
  margin-bottom: 16px;
}
.currency-prefix {
  margin-right: 8px;
  color: var(--color-text-secondary);
}
.hint {
  width: 100%;
  margin: 0;
  color: var(--color-text-secondary);
}
.zone-group {
  gap: 8px;
}
.zone-option.el-radio {
  height: auto;
  min-height: 32px;
  margin-right: 0;
  white-space: normal;
  overflow-wrap: anywhere;
}
.zone-created {
  margin-left: 8px;
  color: var(--color-text-secondary);
}
</style>
