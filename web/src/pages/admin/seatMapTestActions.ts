import { expect } from 'vitest'
import { flushPromises, type VueWrapper } from '@vue/test-utils'

// 三個測試檔共用的座位圖輸入操作；只操作看得到的元素，兩步驟對話框的另一步以 v-show 隱藏
export function findVisibleButton(wrapper: VueWrapper, text: string) {
  return wrapper.findAll('button').find((button) => button.isVisible() && button.text() === text)
}

export async function clickButton(wrapper: VueWrapper, text: string): Promise<void> {
  const button = findVisibleButton(wrapper, text)
  expect(button, `按鈕「${text}」`).toBeDefined()
  await button!.trigger('click')
  await flushPromises()
}

export async function fillField(wrapper: VueWrapper, label: string, value: string): Promise<void> {
  const item = wrapper
    .findAll('.el-form-item')
    .find((candidate) => candidate.isVisible() && candidate.find('.el-form-item__label').text() === label)
  expect(item, `欄位「${label}」`).toBeDefined()
  const input = item!.find('input')
  await input.setValue(value)
  await input.trigger('change')
}

export async function addBatch(wrapper: VueWrapper, zoneCode: string, start: number, end: number): Promise<void> {
  await fillField(wrapper, '分區代碼', zoneCode)
  await fillField(wrapper, '起始號碼', String(start))
  await fillField(wrapper, '結束號碼', String(end))
  await clickButton(wrapper, '加入')
}

export async function addManualRow(wrapper: VueWrapper, zoneCode: string, seatNumber: string): Promise<void> {
  await clickButton(wrapper, wrapper.find('.manual-rows').exists() ? '新增一列' : '手動新增')
  const inputs = wrapper.findAll('.seat-row').at(-1)!.findAll('input')
  await inputs[0]!.setValue(zoneCode)
  await inputs[1]!.setValue(seatNumber)
}

// 四種未通過送出檢查的座位內容（AWU-SEATMAP-SUMMARY-002～005）
export const invalidSeatContents = [
  { id: 'AWU-SEATMAP-SUMMARY-002', reason: '批次產生的分區尚未加入', arrange: (wrapper: VueWrapper) => fillField(wrapper, '分區代碼', 'B') },
  { id: 'AWU-SEATMAP-SUMMARY-003', reason: '手動新增的座位未填完整', arrange: (wrapper: VueWrapper) => addManualRow(wrapper, 'C', '') },
  {
    id: 'AWU-SEATMAP-SUMMARY-004',
    reason: '座位重複',
    arrange: async (wrapper: VueWrapper) => {
      await addBatch(wrapper, 'A', 1, 100)
      await addManualRow(wrapper, 'A', '5')
    },
  },
  { id: 'AWU-SEATMAP-SUMMARY-005', reason: '請至少加入一個座位', arrange: async () => {} },
]
