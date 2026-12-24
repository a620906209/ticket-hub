import { afterEach, describe, expect, it } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import SeatMapEditor from './SeatMapEditor.vue'
import type { SeatRow } from '../../utils/seatMapDraft'

interface EditorApi {
  takeSeats: () => SeatRow[] | null
  hasContent: () => boolean
}

// 表單須在 document 內，點擊 submit 按鈕才會觸發送出
const mountEditor = () => mount(SeatMapEditor, { attachTo: document.body, global: { plugins: [ElementPlus] } })
enableAutoUnmount(afterEach)
const api = (wrapper: VueWrapper) => wrapper.vm as unknown as EditorApi

function formItemInput(wrapper: VueWrapper, label: string) {
  const item = wrapper.findAll('.el-form-item').find((candidate) => candidate.find('.el-form-item__label').text() === label)
  expect(item, `欄位「${label}」`).toBeDefined()
  return item!.find('input')
}

function button(wrapper: VueWrapper, text: string) {
  const found = wrapper.findAll('button').find((candidate) => candidate.text() === text)
  expect(found, `按鈕「${text}」`).toBeDefined()
  return found!
}

async function fill(wrapper: VueWrapper, label: string, value: string): Promise<void> {
  const input = formItemInput(wrapper, label)
  await input.setValue(value)
  await input.trigger('change')
}

async function fillBatch(wrapper: VueWrapper, zoneCode: string, start: number, end: number): Promise<void> {
  await fill(wrapper, '分區代碼', zoneCode)
  await fill(wrapper, '起始號碼', String(start))
  await fill(wrapper, '結束號碼', String(end))
}

async function addBatch(wrapper: VueWrapper, zoneCode: string, start: number, end: number): Promise<void> {
  await fillBatch(wrapper, zoneCode, start, end)
  await button(wrapper, '加入').trigger('click')
  await flushPromises()
}

async function addManualRow(wrapper: VueWrapper, zoneCode: string, seatNumber: string): Promise<void> {
  if (!wrapper.find('.manual-rows').exists()) {
    await button(wrapper, '手動新增').trigger('click')
  } else {
    await button(wrapper, '新增一列').trigger('click')
  }
  const row = wrapper.findAll('.seat-row').at(-1)!
  const inputs = row.findAll('input')
  await inputs[0]!.setValue(zoneCode)
  await inputs[1]!.setValue(seatNumber)
}

const tableRows = (wrapper: VueWrapper) =>
  wrapper.findAll('.el-table__body tr.el-table__row').map((row) => row.findAll('td').slice(0, 3).map((cell) => cell.text()))

const totalText = (wrapper: VueWrapper) => wrapper.find('.seat-total').text()

async function submit(wrapper: VueWrapper): Promise<SeatRow[] | null> {
  const seats = api(wrapper).takeSeats()
  await flushPromises()
  return seats
}

describe('SeatMapEditor 批次產生', () => {
  it('[AWU-SEATMAP-BATCH-001] 以標籤標明三個欄位並即時預覽', async () => {
    const wrapper = mountEditor()

    await fillBatch(wrapper, 'A', 1, 100)

    expect(wrapper.text()).toContain('將產生 A1~A100，共 100 席')
  })

  // 多個輸入框的表單沒有 submit 按鈕時，瀏覽器不會因 Enter 送出；jsdom 不模擬 Enter，以按鈕型別為準
  it('「加入」是批次表單的 submit 按鈕，點一次只加入一筆', async () => {
    const wrapper = mountEditor()

    expect(button(wrapper, '加入').attributes('type')).toBe('submit')

    await addBatch(wrapper, 'A', 1, 100)
    expect(tableRows(wrapper)).toHaveLength(1)
    expect(wrapper.text()).not.toContain('請輸入分區代碼')
  })

  it('[AWU-SEATMAP-BATCH-002] 分區代碼空白與起始大於結束分別顯示原因且不加入', async () => {
    const wrapper = mountEditor()

    await addBatch(wrapper, '', 1, 100)
    expect(wrapper.text()).toContain('請輸入分區代碼')

    await addBatch(wrapper, 'A', 100, 1)
    expect(wrapper.text()).toContain('起始號碼不可大於結束號碼')
    expect(tableRows(wrapper)).toEqual([])
  })

  it('[AWU-SEATMAP-BATCH-003] 重疊範圍不加入，改分區即可加入', async () => {
    const wrapper = mountEditor()
    await addBatch(wrapper, 'A', 1, 100)

    await addBatch(wrapper, 'A', 100, 150)
    expect(wrapper.text()).toContain('與已加入的座位範圍重複')
    expect(tableRows(wrapper)).toHaveLength(1)

    await addBatch(wrapper, 'B', 100, 150)
    expect(wrapper.text()).not.toContain('與已加入的座位範圍重複')
    expect(tableRows(wrapper)).toHaveLength(2)
  })

  it('[AWU-SEATMAP-BATCH-004] 超過 50,000 席不加入，剛好上限可加入', async () => {
    const wrapper = mountEditor()
    await addBatch(wrapper, 'A', 1, 49_999)

    await addBatch(wrapper, 'B', 1, 2)
    expect(wrapper.text()).toContain('座位總數超過上限 50,000 席')
    expect(tableRows(wrapper)).toHaveLength(1)

    await addBatch(wrapper, 'B', 1, 1)
    expect(tableRows(wrapper)).toHaveLength(2)
  })
})

describe('SeatMapEditor 排', () => {
  const inputValue = (wrapper: VueWrapper, label: string) => (formItemInput(wrapper, label).element as HTMLInputElement).value
  const rowCells = (wrapper: VueWrapper) =>
    wrapper.findAll('.el-table__body tr.el-table__row').map((tableRow) => tableRow.findAll('td')[3]!.text())
  const fillManualRowLabel = (wrapper: VueWrapper, index: number, rowLabel: string) =>
    wrapper.findAll('.seat-row')[index]!.find('input[aria-label="手動座位排（選填）"]').setValue(rowLabel)

  it('[AWU-SEATMAP-ROW-001] 每排 20 席：預覽、表格與送出內容都帶排，加入後保留每排座位數', async () => {
    const wrapper = mountEditor()
    await fill(wrapper, '每排座位數（選填）', '20')
    await fillBatch(wrapper, 'A', 1, 45)
    expect(wrapper.find('.preview').text()).toBe('將產生 A1~A45，共 45 席，第 1~3 排')

    await button(wrapper, '加入').trigger('click')
    await flushPromises()

    expect(rowCells(wrapper)).toEqual(['1~3'])
    expect(inputValue(wrapper, '每排座位數（選填）')).toBe('20')
    const seats = (await submit(wrapper))!
    expect(['1', '20', '21', '41', '45'].map((number) => seats.find((seat) => seat.seatNumber === number)?.rowLabel)).toEqual([
      '1', '1', '2', '3', '3',
    ])
  })

  it('[AWU-SEATMAP-ROW-002] 同分區接續排號，刪除前一批後不變', async () => {
    const wrapper = mountEditor()
    await fill(wrapper, '每排座位數（選填）', '20')
    await addBatch(wrapper, 'A', 1, 40)
    await fillBatch(wrapper, 'A', 41, 60)
    expect(wrapper.find('.preview').text()).toContain('第 3 排')
    await addBatch(wrapper, 'A', 41, 60)
    await addBatch(wrapper, 'B', 1, 20)
    expect(rowCells(wrapper)).toEqual(['1~2', '3', '1'])

    await button(wrapper, '刪除').trigger('click')
    await flushPromises()

    expect(rowCells(wrapper)).toEqual(['3', '1'])
    expect((await submit(wrapper))!.find((seat) => seat.zoneCode === 'A')?.rowLabel).toBe('3')
  })

  it('[AWU-SEATMAP-ROW-003] 未填每排座位數時沒有排', async () => {
    const wrapper = mountEditor()
    await fillBatch(wrapper, 'A', 1, 100)
    expect(wrapper.find('.preview').text()).toBe('將產生 A1~A100，共 100 席')

    await addBatch(wrapper, 'A', 1, 100)

    expect(rowCells(wrapper)).toEqual(['—'])
    expect((await submit(wrapper))!.some((seat) => 'rowLabel' in seat)).toBe(false)
  })

  it('[AWU-SEATMAP-ROW-004] 手動座位的排：去除前後空白、空白不送出', async () => {
    const wrapper = mountEditor()
    await addManualRow(wrapper, 'C', '1')
    await fillManualRowLabel(wrapper, 0, ' VIP ')
    await addManualRow(wrapper, 'C', '2')
    await fillManualRowLabel(wrapper, 1, '  ')

    expect(await submit(wrapper)).toStrictEqual([
      { zoneCode: 'C', seatNumber: '1', rowLabel: 'VIP' },
      { zoneCode: 'C', seatNumber: '2' },
    ])
  })

  it('[AWU-SEATMAP-ROW-004] 手動座位的排超過 10 字時顯示原因且不送出，前後空白不計', async () => {
    const wrapper = mountEditor()
    await addManualRow(wrapper, 'C', '1')

    await fillManualRowLabel(wrapper, 0, '12345678901')
    expect(await submit(wrapper)).toBeNull()
    expect(wrapper.text()).toContain('排的長度不可超過 10 字')

    await fillManualRowLabel(wrapper, 0, '  1234567890  ')
    expect((await submit(wrapper))![0]!.rowLabel).toBe('1234567890')
  })

  it('[AWU-SEATMAP-ROW-004] 只填排的列視為不完整，也視為尚未儲存的內容', async () => {
    const wrapper = mountEditor()
    await addManualRow(wrapper, '', '')
    await fillManualRowLabel(wrapper, 0, '1')

    expect(api(wrapper).hasContent()).toBe(true)
    expect(await submit(wrapper)).toBeNull()
    expect(wrapper.find('.seat-row').text()).toContain('此列未填完整')
  })

  it('[AWU-SEATMAP-ROW-006] 每排座位數只接受正整數，清空代表沒有排', async () => {
    const wrapper = mountEditor()
    await fillBatch(wrapper, 'A', 1, 6)

    for (const [typed, corrected, rowText] of [['0', '1', '第 1~6 排'], ['-1', '1', '第 1~6 排'], ['2.5', '3', '第 1~2 排']] as const) {
      await fill(wrapper, '每排座位數（選填）', typed)
      expect(inputValue(wrapper, '每排座位數（選填）')).toBe(corrected)
      expect(wrapper.find('.preview').text()).toContain(rowText)
    }

    await fill(wrapper, '每排座位數（選填）', '')
    expect(inputValue(wrapper, '每排座位數（選填）')).toBe('')
    expect(wrapper.find('.preview').text()).toBe('將產生 A1~A6，共 6 席')
  })
})

describe('SeatMapEditor 已加入座位與送出檢查', () => {
  it('手動新增預設收合', () => {
    const wrapper = mountEditor()

    expect(wrapper.find('.manual-rows').exists()).toBe(false)
    expect(button(wrapper, '手動新增').attributes('aria-expanded')).toBe('false')
  })

  it('[AWU-SEATMAP-SUMMARY-001] 表格顯示分區、範圍、席數，總席數含手動座位，可刪除批次', async () => {
    const wrapper = mountEditor()
    await addBatch(wrapper, 'A', 1, 100)
    await addBatch(wrapper, 'B', 1, 50)
    await addManualRow(wrapper, 'C', '1')

    expect(tableRows(wrapper)).toEqual([['A', '1~100', '100'], ['B', '1~50', '50']])
    expect(totalText(wrapper)).toBe('總席數：151')

    await button(wrapper, '刪除').trigger('click')
    await flushPromises()
    expect(totalText(wrapper)).toBe('總席數：51')
  })

  it('[AWU-SEATMAP-SUMMARY-002] 分區代碼已填但未加入時不送出', async () => {
    const wrapper = mountEditor()
    await addBatch(wrapper, 'A', 1, 2)
    await fill(wrapper, '分區代碼', 'B')

    expect(await submit(wrapper)).toBeNull()
    expect(wrapper.text()).toContain('批次產生的分區尚未加入')
  })

  it.each([['C', ''], ['', '1']])('[AWU-SEATMAP-SUMMARY-003] 手動列只填一半時標示該列 (%s, %s)', async (zoneCode, seatNumber) => {
    const wrapper = mountEditor()
    await addManualRow(wrapper, '', '')
    await addManualRow(wrapper, zoneCode, seatNumber)

    expect(await submit(wrapper)).toBeNull()
    const rows = wrapper.findAll('.seat-row')
    expect(rows[0]!.text()).not.toContain('此列未填完整')
    expect(rows[1]!.text()).toContain('此列未填完整')
  })

  it('[AWU-SEATMAP-SUMMARY-004] 手動座位與批次重複時不送出，座號「05」可送出', async () => {
    const wrapper = mountEditor()
    await addBatch(wrapper, 'A', 1, 100)
    await addManualRow(wrapper, 'A', '5')

    expect(await submit(wrapper)).toBeNull()
    expect(wrapper.text()).toContain('座位重複：A 區 5 號')

    await wrapper.find('.seat-row').findAll('input')[1]!.setValue('05')
    expect(await submit(wrapper)).toHaveLength(101)
    expect(wrapper.text()).not.toContain('座位重複')
  })

  it('[AWU-SEATMAP-SUMMARY-005] 沒有座位時不送出', async () => {
    const wrapper = mountEditor()

    expect(await submit(wrapper)).toBeNull()
    expect(wrapper.text()).toContain('請至少加入一個座位')
  })

  it('批次加入後清空分區代碼並去除前後空白，取得展開後的座位', async () => {
    const wrapper = mountEditor()
    await addBatch(wrapper, ' A ', 1, 2)

    expect((formItemInput(wrapper, '分區代碼').element as HTMLInputElement).value).toBe('')
    expect(await submit(wrapper)).toEqual([{ zoneCode: 'A', seatNumber: '1' }, { zoneCode: 'A', seatNumber: '2' }])
  })

  it('hasContent 涵蓋批次、手動列與未加入的分區代碼', async () => {
    const empty = mountEditor()
    await addManualRow(empty, '', '')
    expect(api(empty).hasContent()).toBe(false)

    const manual = mountEditor()
    await addManualRow(manual, 'A', '')
    expect(api(manual).hasContent()).toBe(true)

    const draft = mountEditor()
    await fill(draft, '分區代碼', 'A')
    expect(api(draft).hasContent()).toBe(true)

    const batched = mountEditor()
    await addBatch(batched, 'A', 1, 1)
    expect(api(batched).hasContent()).toBe(true)
  })
})
