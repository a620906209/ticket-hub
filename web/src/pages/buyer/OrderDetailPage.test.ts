import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises } from '@vue/test-utils'
import { ElMessage, ElMessageBox } from 'element-plus'
import OrderDetailPage from './OrderDetailPage.vue'
import pageSource from './OrderDetailPage.vue?raw'
import * as ordersApi from '../../api/orders'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import type { MyOrderDetail } from '../../types/apiResponses'
import {
  HELD_UNTIL_UTC,
  buildPaidOrder,
  buildPendingOrder,
  createDeferred,
  findButton,
  isButtonDisabled,
  mountOrderPageAt,
} from './orderPageTestSupport'
import { formatDateTimeWithWeekday } from '../../utils/dateTimeWithWeekday'

vi.mock('../../api/orders')

// 沒卸載的頁面仍以真實時鐘倒數；在後面案例的假時鐘期間觸發時會排出假計時器，讓計時器數量的斷言偶發失敗。
enableAutoUnmount(afterEach)

const HELD_UNTIL_TEXT = `保留至 ${formatDateTimeWithWeekday(HELD_UNTIL_UTC)}`

const NOW = new Date('2030-01-01T00:00:00Z')

function heldUntilAfter(milliseconds: number): string {
  return new Date(NOW.getTime() + milliseconds).toISOString()
}

function mountDetailPage(path = '/orders/order-1') {
  return mountOrderPageAt(path, '/orders/:id', OrderDetailPage)
}

// v-loading 關閉後遮罩會以 v-show 隱藏、延遲移除 DOM，只能以可見性判斷，不能以存在與否判斷。
function isPageLoadingVisible(wrapper: Awaited<ReturnType<typeof mountDetailPage>>['wrapper']): boolean {
  const mask = wrapper.find('.el-loading-mask')
  return mask.exists() && mask.isVisible()
}

function expectNoPendingActions(wrapper: Awaited<ReturnType<typeof mountDetailPage>>['wrapper']): void {
  expect(findButton(wrapper, '確認付款')).toBeUndefined()
  expect(findButton(wrapper, '取消訂單')).toBeUndefined()
}

describe('OrderDetailPage 訂單明細', () => {
  beforeEach(() => {
    vi.mocked(ordersApi.getMyOrderDetail).mockReset()
    vi.mocked(ordersApi.getTicketQrCodeBlob).mockReset()
    vi.mocked(ordersApi.confirmOrder).mockReset()
    vi.mocked(ordersApi.cancelOrder).mockReset()
    vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} }) as never)
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
  })

  describe('既有顯示行為', () => {
    it('[BW-MYORDER-DETAIL-001 開啟訂單明細頁查看已出票訂單] Paid 訂單顯示已付款、已出票與查看 QR Code，不顯示保留時間', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPaidOrder())
      const { wrapper } = await mountDetailPage()

      expect(wrapper.text()).toContain('已付款')
      expect(wrapper.text()).toContain('已出票')
      expect(wrapper.text()).toContain('查看 QR Code')
      expect(wrapper.text()).not.toContain('保留至')
      expect(wrapper.text()).not.toContain('Paid')
      expect(wrapper.text()).not.toContain('Issued')
      expect(wrapper.text()).toContain('活動Spring Concert')
      expect(wrapper.text()).toContain('票種：A')
      expect(wrapper.text()).toContain('座位：A-12')
    })

    it.each([
      ['Pending', '待付款'],
      ['Paid', '已付款'],
      ['Cancelled', '已取消'],
      ['Expired', '已逾時'],
    ])('[BW-MYORDER-INFO-004] orderInfo_When%s_ShowsFieldsInOrderAndUnitPrice', async (status, statusText) => {
      // 以本地時間建構，斷言不受執行環境時區影響
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(
        buildPendingOrder({
          status,
          eventStartAtUtc: new Date(2027, 1, 14, 19, 0, 0).toISOString(),
          createdAtUtc: new Date(2026, 11, 24, 9, 5, 0).toISOString(),
          totalAmount: 2700,
          items: [
            ...buildPendingOrder().items,
            // 數量大於 1，單價才會與小計不同
            { id: 'item-2', eventSeatId: null, ticketTypeId: 'ticket-type-2', seatZoneCode: null, seatNumber: null, ticketTypeName: 'B', quantity: 2, unitPrice: 750, tickets: [] },
          ],
        }),
      )
      const { wrapper } = await mountDetailPage()

      const rows = wrapper.findAll('.order-info > div').map((row) => [row.find('dt').text(), row.find('dd').text()])
      expect(rows).toEqual([
        ['活動', 'Spring Concert'],
        ['活動時間', '2027/2/14（週日） 19:00'],
        ['狀態', statusText],
        ['下單時間', '2026/12/24（週四） 09:05'],
        ['訂單金額', 'NT$2,700'],
        ['訂單編號', 'order-1'],
      ])
      const unitPrices = wrapper.findAll('.order-item').map((item) => item.findAll('p').map((p) => p.text()).find((text) => text.startsWith('單價')))
      expect(unitPrices).toEqual(['單價：NT$1,200', '單價：NT$750'])
    })

    // jsdom 不排版：實際寬度由瀏覽器量測（order-info-display tasks 3.2），這裡只擋住拿掉換行。
    it('[BW-MYORDER-INFO-005] orderInfo_WrapsLongEventTitle', () => {
      expect(pageSource).toMatch(/\.order-info dd \{[^}]*overflow-wrap: anywhere;/)
    })

    // 2026-10-13 走查：電腦沒有相機時核銷頁只能手動輸入 Ticket ID，但整個系統都看不到這個值，票無法核銷。
    it('[BW-MYORDER-TICKET-ID-001] 每張票券顯示完整 Ticket ID，供相機不可用時手動核銷', async () => {
      const ticketId = '366d6241-3a79-421a-9534-75764fc4a7f5'
      const order = buildPaidOrder()
      order.items[0].tickets = [{ id: ticketId, status: 'Issued' }]
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(order)
      const { wrapper } = await mountDetailPage()

      expect(wrapper.find('.ticket-id').text()).toBe(`Ticket ID：${ticketId}`)
    })

    it('[BW-MYORDER-DISPLAY-001] 座位項目顯示票種與「分區-號碼」，計數項目的座位顯示「—」', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(
        buildPendingOrder({
          items: [
            {
              id: 'seat-item',
              eventSeatId: 'seat-1',
              ticketTypeId: 'ticket-type-a',
              seatZoneCode: 'A',
              seatNumber: '12',
              ticketTypeName: 'A',
              quantity: 1,
              unitPrice: 1200,
              tickets: [],
            },
            {
              id: 'count-item',
              eventSeatId: null,
              ticketTypeId: 'ticket-type-standing',
              seatZoneCode: null,
              seatNumber: null,
              ticketTypeName: '站票',
              quantity: 2,
              unitPrice: 800,
              tickets: [],
            },
          ],
        }),
      )
      const { wrapper } = await mountDetailPage()

      const items = wrapper.findAll('.order-item')
      expect(items).toHaveLength(2)
      expect(items[0].text()).toContain('票種：A')
      expect(items[0].text()).toContain('座位：A-12')
      expect(items[1].text()).toContain('票種：站票')
      expect(items[1].text()).toContain('座位：—')
    })

    it('[BW-MYORDER-DISPLAY-001] 舊訂單項目票種名稱為 null 時顯示「—」', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(
        buildPendingOrder({
          items: [
            {
              id: 'legacy-item',
              eventSeatId: 'seat-1',
              ticketTypeId: null,
              seatZoneCode: 'A',
              seatNumber: '12',
              ticketTypeName: null,
              quantity: 1,
              unitPrice: 1200,
              tickets: [],
            },
          ],
        }),
      )
      const { wrapper } = await mountDetailPage()

      const item = wrapper.find('.order-item')
      expect(item.text()).toContain('票種：—')
      expect(item.text()).toContain('座位：A-12')
    })

    // 活動名稱、票種名稱、分區皆由 Organizer 輸入，MUST 以文字插值渲染（design.md 安全確認-前端）。
    it('[BW-MYORDER-DISPLAY-001] 活動名稱、票種名稱與分區含 HTML 標籤時原樣以文字顯示，不產生元素', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(
        buildPendingOrder({
          eventTitle: '<img src=x onerror=alert(1)>',
          items: [
            {
              id: 'item-1',
              eventSeatId: 'seat-1',
              ticketTypeId: 'ticket-type-1',
              seatZoneCode: '<b>zone</b>',
              seatNumber: '12',
              ticketTypeName: '<i>vip</i>',
              quantity: 1,
              unitPrice: 1200,
              tickets: [],
            },
          ],
        }),
      )
      const { wrapper } = await mountDetailPage()

      expect(wrapper.text()).toContain('<img src=x onerror=alert(1)>')
      expect(wrapper.text()).toContain('<i>vip</i>')
      expect(wrapper.text()).toContain('<b>zone</b>-12')
      expect(wrapper.find('.order-detail-page img').exists()).toBe(false)
      expect(wrapper.find('.order-item b').exists()).toBe(false)
      expect(wrapper.find('.order-item i').exists()).toBe(false)
    })

    it('[BW-MYORDER-QR-001 點選查看 QR Code] 以票券 Id 取得 Blob、建立 Object URL，切換或卸載時釋放 URL', async () => {
      const createObjectURL = vi.fn().mockReturnValueOnce('blob:ticket-1').mockReturnValueOnce('blob:ticket-2')
      const revokeObjectURL = vi.fn()
      vi.stubGlobal('URL', { createObjectURL, revokeObjectURL })
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(
        buildPaidOrder({
          items: [
            {
              id: 'item-1',
              eventSeatId: 'seat-1',
              ticketTypeId: null,
              seatZoneCode: 'A',
              seatNumber: '1',
              ticketTypeName: null,
              quantity: 2,
              unitPrice: 1200,
              tickets: [
                { id: 'ticket-1', status: 'Issued' },
                { id: 'ticket-2', status: 'Redeemed' },
              ],
            },
          ],
        }),
      )
      vi.mocked(ordersApi.getTicketQrCodeBlob).mockResolvedValue(new Blob(['png'], { type: 'image/png' }))
      const { wrapper } = await mountDetailPage()

      const buttons = wrapper.findAll('button').filter((button) => button.text().includes('查看 QR Code'))
      await buttons[0].trigger('click')
      await flushPromises()
      expect(ordersApi.getTicketQrCodeBlob).toHaveBeenCalledWith('ticket-1')
      expect(createObjectURL).toHaveBeenCalledOnce()
      expect(wrapper.find('img[alt="票券 QR Code"]').attributes('src')).toBe('blob:ticket-1')

      await buttons[1].trigger('click')
      await flushPromises()
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:ticket-1')
      expect(wrapper.find('img[alt="票券 QR Code"]').attributes('src')).toBe('blob:ticket-2')

      wrapper.unmount()
      expect(revokeObjectURL).toHaveBeenCalledWith('blob:ticket-2')
    })

    it('[BW-MYORDER-DETAIL-002 開啟尚未出票訂單的明細頁] Pending 訂單顯示待付款、保留時間與尚未出票，不顯示 QR Code 操作', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
      const { wrapper } = await mountDetailPage()

      expect(wrapper.text()).toContain('待付款')
      expect(wrapper.text()).toContain(HELD_UNTIL_TEXT)
      expect(wrapper.text()).toContain('尚未出票')
      expect(wrapper.text()).not.toContain('查看 QR Code')
    })

    it('[BW-MYORDER-NOTFOUND-001 直接以網址開啟不存在的訂單明細頁] 明細 API 回傳 404 時顯示找不到提示與返回列表操作', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockRejectedValue(new ApiError(404, { detail: 'not found' }))
      const { wrapper } = await mountDetailPage()

      expect(wrapper.text()).toContain('找不到這筆訂單')
      expect(wrapper.text()).toContain('返回我的訂單')
      expect(wrapper.text()).not.toContain('訂單編號')
    })

    it('[BW-MYORDER-FORBIDDEN-001 直接以網址開啟非本人的訂單明細頁] 明細 API 回傳 403 時顯示無權限提示與返回列表操作', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockRejectedValue(new ApiError(403, { detail: 'forbidden' }))
      const { wrapper } = await mountDetailPage()

      expect(wrapper.text()).toContain('你沒有權限查看這筆訂單')
      expect(wrapper.text()).toContain('返回我的訂單')
      expect(wrapper.text()).not.toContain('訂單編號')
    })

    // 前端刻意不做 GUID 格式檢查，唯一的格式驗證層是後端路由約束（design.md 安全確認）。
    it('[BW-MYORDER-INVALID-ID-001] 以非 GUID 的 Id 開啟時以原值查詢，依 404 顯示找不到提示', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockRejectedValue(new ApiError(404, { detail: 'not found' }))
      const { wrapper } = await mountDetailPage('/orders/not-a-guid')

      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledWith('not-a-guid')
      expect(wrapper.text()).toContain('找不到這筆訂單')
      expect(wrapper.text()).toContain('返回我的訂單')
    })

    it('票券標籤：Issued 渲染成功色「已出票」、Redeemed 渲染中性色「已核銷」', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(
        buildPaidOrder({
          items: [
            {
              id: 'item-1',
              eventSeatId: 'seat-1',
              ticketTypeId: null,
              seatZoneCode: 'A',
              seatNumber: '1',
              ticketTypeName: null,
              quantity: 2,
              unitPrice: 1200,
              tickets: [
                { id: 'ticket-1', status: 'Issued' },
                { id: 'ticket-2', status: 'Redeemed' },
              ],
            },
          ],
        }),
      )
      const { wrapper } = await mountDetailPage()

      const ticketTags = wrapper.findAll('.ticket-list .el-tag')
      expect(ticketTags[0].classes()).toContain('el-tag--success')
      expect(ticketTags[0].text()).toBe('已出票')
      expect(ticketTags[1].classes()).toContain('el-tag--info')
      expect(ticketTags[1].text()).toBe('已核銷')
    })

    // 未知值原樣顯示的規定（BW-MYORDER-DISPLAY-002 的票券面）必須在頁面層成立：只測 statusLabels 純函式時，
    // 頁面若以 QR Code 條件包住整筆票券，未知狀態的票券會整筆消失而測試仍通過。
    it('[BW-MYORDER-DISPLAY-002] 未知票券狀態原樣顯示為中性色標籤，但不提供查看 QR Code', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(
        buildPaidOrder({
          items: [
            {
              id: 'item-1',
              eventSeatId: 'seat-1',
              ticketTypeId: null,
              seatZoneCode: 'A',
              seatNumber: '1',
              ticketTypeName: null,
              quantity: 2,
              unitPrice: 1200,
              tickets: [
                { id: 'ticket-1', status: 'Issued' },
                { id: 'ticket-2', status: 'Transferred' },
              ],
            },
          ],
        }),
      )
      const { wrapper } = await mountDetailPage()

      const ticketRows = wrapper.findAll('.ticket-list li')
      expect(ticketRows).toHaveLength(2)
      const unknownTag = ticketRows[1].find('.el-tag')
      expect(unknownTag.text()).toBe('Transferred')
      expect(unknownTag.classes()).toContain('el-tag--info')
      expect(ticketRows[1].text()).not.toContain('查看 QR Code')
      expect(ticketRows[0].text()).toContain('查看 QR Code')
    })
  })

  describe('Pending 訂單的確認付款與取消', () => {
    it('[BW-PENDING-001] 確認付款成功後重新查詢，顯示已付款、票券與查看 QR Code，不再顯示操作', async () => {
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockResolvedValueOnce(buildPaidOrder())
      vi.mocked(ordersApi.confirmOrder).mockResolvedValue()
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()

      expect(ordersApi.confirmOrder).toHaveBeenCalledExactlyOnceWith('order-1')
      expect(ElMessage.success).toHaveBeenCalledWith('付款成功，票券已出票')
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).toContain('已付款')
      expect(wrapper.text()).toContain('查看 QR Code')
      expect(wrapper.text()).not.toContain('保留至')
      expectNoPendingActions(wrapper)
    })

    it('[BW-PENDING-002] 取消訂單先確認，確認後才呼叫取消 API，完成後顯示已取消', async () => {
      const dialog = createDeferred<unknown>()
      vi.spyOn(ElMessageBox, 'confirm').mockReturnValue(dialog.promise as never)
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockResolvedValueOnce(buildPendingOrder({ status: 'Cancelled' }))
      vi.mocked(ordersApi.cancelOrder).mockResolvedValue()
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '取消訂單')!.trigger('click')
      await flushPromises()
      expect(ordersApi.cancelOrder).not.toHaveBeenCalled()

      dialog.resolve('confirm')
      await flushPromises()

      expect(ordersApi.cancelOrder).toHaveBeenCalledExactlyOnceWith('order-1')
      expect(ElMessage.success).toHaveBeenCalledWith('訂單已取消')
      expect(wrapper.text()).toContain('已取消')
      expect(wrapper.text()).not.toContain('保留至')
      expectNoPendingActions(wrapper)
    })

    it.each([
      ['Expired', '已逾時'],
      ['Cancelled', '已取消'],
    ])('[BW-PENDING-003] 確認付款失敗且重新查詢為 %s：顯示「%s」，失敗訊息在重新查詢完成後仍存在', async (status, label) => {
      const refresh = createDeferred<MyOrderDetail>()
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockReturnValueOnce(refresh.promise)
      vi.mocked(ordersApi.confirmOrder).mockRejectedValue(new ApiError(409, { detail: '訂單已逾時' }))
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()
      expect(wrapper.text()).not.toContain('訂單已逾時')

      refresh.resolve(buildPendingOrder({ status }))
      await flushPromises()

      expect(wrapper.text()).toContain(label)
      expect(wrapper.text()).toContain('訂單已逾時')
      expect(wrapper.text()).not.toContain('保留至')
      expectNoPendingActions(wrapper)
    })

    it.each(['Paid', 'Cancelled', 'Expired'])('[BW-PENDING-004] %s 訂單不顯示確認付款與取消訂單', async (status) => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder({ status }))
      const { wrapper } = await mountDetailPage()

      expect(wrapper.text()).toContain('訂單編號order-1')
      expectNoPendingActions(wrapper)
    })

    it('[BW-PENDING-005] 確認付款 API 未回應時兩按鈕皆停用', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
      vi.mocked(ordersApi.confirmOrder).mockReturnValue(new Promise(() => {}))
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()

      expect(isButtonDisabled(wrapper, '確認付款')).toBe(true)
      expect(isButtonDisabled(wrapper, '取消訂單')).toBe(true)
    })

    it('[BW-PENDING-005] 確認取消後、取消 API 未回應時兩按鈕皆停用', async () => {
      vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as never)
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
      vi.mocked(ordersApi.cancelOrder).mockReturnValue(new Promise(() => {}))
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '取消訂單')!.trigger('click')
      await flushPromises()

      expect(ordersApi.cancelOrder).toHaveBeenCalledOnce()
      expect(isButtonDisabled(wrapper, '確認付款')).toBe(true)
      expect(isButtonDisabled(wrapper, '取消訂單')).toBe(true)
    })

    it.each(['cancel', 'close'])('[BW-PENDING-006] 確認對話框以 %s 結束時不呼叫取消 API、維持待付款、無錯誤', async (reason) => {
      vi.spyOn(ElMessageBox, 'confirm').mockRejectedValue(reason)
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '取消訂單')!.trigger('click')
      await flushPromises()

      expect(ordersApi.cancelOrder).not.toHaveBeenCalled()
      expect(wrapper.text()).toContain('待付款')
      expect(wrapper.find('.el-alert--error').exists()).toBe(false)
    })

    it('[BW-PENDING-007] 操作後重新查詢期間保留原畫面內容，不顯示整頁載入狀態', async () => {
      const refresh = createDeferred<MyOrderDetail>()
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockReturnValueOnce(refresh.promise)
      vi.mocked(ordersApi.confirmOrder).mockResolvedValue()
      const { wrapper } = await mountDetailPage()
      // 首次載入的遮罩在 jsdom 內要等 Element Plus 的 400ms 離場計時器才會消失，先等它消失，
      // 下面的斷言才能證明重新查詢沒有「重新」顯示整頁載入狀態。
      await vi.waitFor(() => expect(isPageLoadingVisible(wrapper)).toBe(false), { timeout: 5000 })

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()

      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).toContain('訂單編號order-1')
      expect(wrapper.text()).toContain('訂單項目')
      expect(isPageLoadingVisible(wrapper)).toBe(false)

      refresh.resolve(buildPaidOrder())
      await flushPromises()
      expect(wrapper.text()).toContain('已付款')
    })

    it('首次載入期間顯示整頁載入狀態（BW-PENDING-007 的對照組，確保上一個斷言不是空洞通過）', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockReturnValue(new Promise(() => {}))
      const { wrapper } = await mountDetailPage()

      expect(isPageLoadingVisible(wrapper)).toBe(true)
    })

    it('[BW-PENDING-008] 取消失敗（409）且重新查詢為 Paid：顯示已付款與失敗訊息，無操作', async () => {
      vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as never)
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockResolvedValueOnce(buildPaidOrder())
      vi.mocked(ordersApi.cancelOrder).mockRejectedValue(new ApiError(409, { detail: '訂單狀態已變更' }))
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '取消訂單')!.trigger('click')
      await flushPromises()

      expect(wrapper.text()).toContain('已付款')
      expect(wrapper.text()).toContain('訂單狀態已變更')
      expectNoPendingActions(wrapper)
    })

    it('[BW-PENDING-009] 重新查詢失敗時隱藏操作並提供重新整理，重新整理查詢中停用', async () => {
      const manualRefresh = createDeferred<MyOrderDetail>()
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockReturnValueOnce(manualRefresh.promise)
      vi.mocked(ordersApi.confirmOrder).mockResolvedValue()
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()

      expect(wrapper.text()).toContain('載入訂單明細失敗')
      expect(findButton(wrapper, '重新整理')).toBeDefined()
      expect(wrapper.text()).not.toContain('保留至')
      expectNoPendingActions(wrapper)

      await findButton(wrapper, '重新整理')!.trigger('click')
      await flushPromises()
      expect(isButtonDisabled(wrapper, '重新整理')).toBe(true)

      manualRefresh.resolve(buildPaidOrder())
      await flushPromises()
      expect(wrapper.text()).toContain('已付款')
      expect(findButton(wrapper, '重新整理')).toBeUndefined()
    })

    // 隱藏只針對「畫面可能過時」的期間：重新整理取得仍為 Pending 的最新資料後，保留時間與操作都必須回來，
    // 否則買家會卡在無法付款的狀態。
    it('[BW-PENDING-009] 重新查詢失敗後重新整理仍為 Pending：保留至與操作按鈕恢復顯示', async () => {
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockResolvedValueOnce(buildPendingOrder())
      vi.mocked(ordersApi.confirmOrder).mockRejectedValue(new ApiError(409, { detail: '付款被拒' }))
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()
      expect(wrapper.text()).not.toContain('保留至')

      await findButton(wrapper, '重新整理')!.trigger('click')
      await flushPromises()

      expect(wrapper.text()).toContain(HELD_UNTIL_TEXT)
      expect(isButtonDisabled(wrapper, '確認付款')).toBe(false)
      expect(isButtonDisabled(wrapper, '取消訂單')).toBe(false)
      expect(findButton(wrapper, '重新整理')).toBeUndefined()
    })

    it('[BW-PENDING-010] 切換訂單時較晚回來的舊訂單回應不覆蓋畫面', async () => {
      const detailA = createDeferred<MyOrderDetail>()
      const detailB = createDeferred<MyOrderDetail>()
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation((id) =>
        id === 'order-a' ? detailA.promise : detailB.promise,
      )
      const { wrapper, router } = await mountDetailPage('/orders/order-a')

      await router.push('/orders/order-b')
      await flushPromises()
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledWith('order-b')

      detailB.resolve(buildPaidOrder({ id: 'order-b' }))
      await flushPromises()
      detailA.resolve(buildPendingOrder({ id: 'order-a' }))
      await flushPromises()

      expect(wrapper.text()).toContain('訂單編號order-b')
      expect(wrapper.text()).not.toContain('order-a')
      expect(wrapper.text()).toContain('已付款')
      expectNoPendingActions(wrapper)
    })

    it('[BW-PENDING-011] 確認付款遭頻率限制（429）：重新查詢並顯示固定文案', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
      vi.mocked(ordersApi.confirmOrder).mockRejectedValue(new ApiError(429, { detail: 'Too Many Requests' }))
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()

      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).toContain('請求過於頻繁，請稍後再試')
      expect(wrapper.text()).not.toContain('Too Many Requests')
    })

    it('[BW-PENDING-011] 取消訂單遭頻率限制（429）：重新查詢並顯示固定文案', async () => {
      vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as never)
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
      vi.mocked(ordersApi.cancelOrder).mockRejectedValue(new ApiError(429, { detail: 'Too Many Requests' }))
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '取消訂單')!.trigger('click')
      await flushPromises()

      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).toContain('請求過於頻繁，請稍後再試')
    })

    it('[BW-PENDING-012] 付款被拒（409）且仍為 Pending：顯示失敗訊息、保留至與可用的操作，可再次嘗試', async () => {
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockResolvedValueOnce(buildPendingOrder())
        .mockResolvedValueOnce(buildPaidOrder())
      vi.mocked(ordersApi.confirmOrder)
        .mockRejectedValueOnce(new ApiError(409, { detail: '付款被拒' }))
        .mockResolvedValueOnce()
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()

      expect(wrapper.text()).toContain('待付款')
      expect(wrapper.text()).toContain(HELD_UNTIL_TEXT)
      expect(wrapper.text()).toContain('付款被拒')
      expect(isButtonDisabled(wrapper, '確認付款')).toBe(false)
      expect(isButtonDisabled(wrapper, '取消訂單')).toBe(false)

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()

      expect(ordersApi.confirmOrder).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).toContain('已付款')
    })

    it.each([
      ['resolve', undefined],
      ['reject', new ApiError(409, { detail: '付款被拒' })],
    ])('[BW-PENDING-013] 切換訂單後舊訂單的確認回應（%s）不顯示提示、不重新查詢舊訂單', async (outcome, error) => {
      const confirmA = createDeferred<void>()
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async (id) =>
        id === 'order-a' ? buildPendingOrder({ id: 'order-a' }) : buildPaidOrder({ id: 'order-b' }),
      )
      vi.mocked(ordersApi.confirmOrder).mockReturnValue(confirmA.promise)
      const { wrapper, router } = await mountDetailPage('/orders/order-a')

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()
      await router.push('/orders/order-b')
      await flushPromises()
      const detailCallsForA = vi.mocked(ordersApi.getMyOrderDetail).mock.calls.filter(([id]) => id === 'order-a').length

      if (outcome === 'resolve') confirmA.resolve()
      else confirmA.reject(error)
      await flushPromises()

      expect(ElMessage.success).not.toHaveBeenCalled()
      expect(wrapper.find('.el-alert--error').exists()).toBe(false)
      expect(vi.mocked(ordersApi.getMyOrderDetail).mock.calls.filter(([id]) => id === 'order-a')).toHaveLength(
        detailCallsForA,
      )
      expect(wrapper.text()).toContain('訂單編號order-b')
      expect(wrapper.text()).toContain('已付款')
    })
    // 逾時或連線中斷時付款／取消可能已在後端完成：以重新查詢的狀態為準，不能直接說失敗讓買家重做。
    describe('結果不明', () => {
      const UNKNOWN_RESULT_ERRORS = [
        { kind: '逾時', error: () => new RequestTimeoutError() },
        { kind: '連線失敗', error: () => new TypeError('Failed to fetch') },
        { kind: '502', error: () => new ApiError(502, null) },
        { kind: '504', error: () => new ApiError(504, null) },
      ]
      const ACTIONS = [
        {
          button: '確認付款',
          api: () => vi.mocked(ordersApi.confirmOrder),
          targetStatus: 'Paid',
          successMessage: '付款成功，票券已出票',
          failureMessage: '確認付款失敗',
          unknownMessage: '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否重新付款。',
          otherStatuses: ['Expired', 'Cancelled'],
        },
        {
          button: '取消訂單',
          api: () => vi.mocked(ordersApi.cancelOrder),
          targetStatus: 'Cancelled',
          successMessage: '訂單已取消',
          failureMessage: '取消訂單失敗',
          unknownMessage: '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否再次取消。',
          otherStatuses: ['Paid', 'Expired'],
        },
      ]
      const STATUS_TEXT: Record<string, string> = { Paid: '已付款', Cancelled: '已取消', Expired: '已逾時' }
      const CASES = ACTIONS.flatMap((action) => UNKNOWN_RESULT_ERRORS.map((failure) => ({ ...action, ...failure })))

      function buildOrderWithStatus(status: string): MyOrderDetail {
        return status === 'Paid' ? buildPaidOrder() : buildPendingOrder({ status })
      }

      function errorTitles(wrapper: Awaited<ReturnType<typeof mountDetailPage>>['wrapper']): string[] {
        return wrapper.findAll('.el-alert--error .el-alert__title').map((title) => title.text())
      }

      async function pressAction(wrapper: Awaited<ReturnType<typeof mountDetailPage>>['wrapper'], button: string) {
        await findButton(wrapper, button)!.trigger('click')
        await flushPromises()
      }

      beforeEach(() => {
        vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as never)
      })

      it.each(CASES)(
        '[BW-PENDING-UNKNOWN-001／005] action_WhenResultUnknownButCompleted_ShowsSuccess（$button，$kind）',
        async ({ button, api, error, targetStatus, successMessage }) => {
          vi.mocked(ordersApi.getMyOrderDetail)
            .mockResolvedValueOnce(buildPendingOrder())
            .mockResolvedValue(buildOrderWithStatus(targetStatus))
          api().mockRejectedValue(error())
          const { wrapper } = await mountDetailPage()

          await pressAction(wrapper, button)

          expect(ElMessage.success).toHaveBeenCalledExactlyOnceWith(successMessage)
          expect(errorTitles(wrapper)).toEqual([])
          expect(wrapper.text()).toContain(STATUS_TEXT[targetStatus])
          expectNoPendingActions(wrapper)
          expect(api()).toHaveBeenCalledTimes(1)
        },
      )

      it.each(CASES)(
        '[BW-PENDING-UNKNOWN-002] action_WhenResultUnknownAndStillPending_ShowsUnknownMessage（$button，$kind）',
        async ({ button, api, error, unknownMessage }) => {
          vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
          api().mockRejectedValue(error())
          const { wrapper } = await mountDetailPage()

          await pressAction(wrapper, button)

          expect(errorTitles(wrapper)).toEqual([unknownMessage])
          expect(ElMessage.success).not.toHaveBeenCalled()
          expect(isButtonDisabled(wrapper, '確認付款')).toBe(false)
          expect(isButtonDisabled(wrapper, '取消訂單')).toBe(false)
          expect(api()).toHaveBeenCalledTimes(1)
        },
      )

      it.each(CASES)(
        '[BW-PENDING-UNKNOWN-003] action_WhenResultUnknownAndRefreshFails_ShowsBothMessages（$button，$kind）',
        async ({ button, api, error, unknownMessage }) => {
          vi.mocked(ordersApi.getMyOrderDetail)
            .mockResolvedValueOnce(buildPendingOrder())
            .mockRejectedValue(new TypeError('Failed to fetch'))
          api().mockRejectedValue(error())
          const { wrapper } = await mountDetailPage()

          await pressAction(wrapper, button)

          expect(errorTitles(wrapper)).toContain(unknownMessage)
          expect(errorTitles(wrapper)).toContain('載入訂單明細失敗')
          expect(findButton(wrapper, '重新整理')).toBeDefined()
          expect(ElMessage.success).not.toHaveBeenCalled()
          expectNoPendingActions(wrapper)
          expect(api()).toHaveBeenCalledTimes(1)
        },
      )

      it.each(CASES.flatMap((testCase) => testCase.otherStatuses.map((status) => ({ ...testCase, status }))))(
        '[BW-PENDING-UNKNOWN-004] action_WhenResultUnknownButOrderInOtherStatus_ShowsFailure（$button，$status，$kind）',
        async ({ button, api, error, status, failureMessage }) => {
          vi.mocked(ordersApi.getMyOrderDetail)
            .mockResolvedValueOnce(buildPendingOrder())
            .mockResolvedValue(buildOrderWithStatus(status))
          api().mockRejectedValue(error())
          const { wrapper } = await mountDetailPage()

          await pressAction(wrapper, button)

          expect(errorTitles(wrapper)).toEqual([failureMessage])
          expect(ElMessage.success).not.toHaveBeenCalled()
          expect(wrapper.text()).toContain(STATUS_TEXT[status])
          expect(api()).toHaveBeenCalledTimes(1)
        },
      )

      it('[WRT-UNKNOWN-002] confirmPayment_WhenServerRepliesFailureButOrderPaid_StillShowsFailure', async () => {
        vi.mocked(ordersApi.getMyOrderDetail)
          .mockResolvedValueOnce(buildPendingOrder())
          .mockResolvedValue(buildPaidOrder())
        vi.mocked(ordersApi.confirmOrder).mockRejectedValue(new ApiError(500, { detail: '伺服器發生錯誤' }))
        const { wrapper } = await mountDetailPage()

        await pressAction(wrapper, '確認付款')

        expect(errorTitles(wrapper)).toEqual(['伺服器發生錯誤'])
        expect(ElMessage.success).not.toHaveBeenCalled()
      })

      // 重新查詢最長等 30 秒：這段期間換了訂單，畫面上的狀態屬於另一筆，不能拿來判斷舊操作。
      it('[BW-PENDING-013] confirmPayment_WhenOrderSwitchedDuringUnknownRefresh_ShowsNothing', async () => {
        const refreshA = createDeferred<MyOrderDetail>()
        vi.mocked(ordersApi.getMyOrderDetail)
          .mockResolvedValueOnce(buildPendingOrder({ id: 'order-a' }))
          .mockReturnValueOnce(refreshA.promise)
          .mockResolvedValue(buildPaidOrder({ id: 'order-b' }))
        vi.mocked(ordersApi.confirmOrder).mockRejectedValue(new RequestTimeoutError())
        const { wrapper, router } = await mountDetailPage('/orders/order-a')

        await pressAction(wrapper, '確認付款')
        await router.push('/orders/order-b')
        await flushPromises()
        refreshA.resolve(buildPaidOrder({ id: 'order-a' }))
        await flushPromises()

        expect(ElMessage.success).not.toHaveBeenCalled()
        expect(errorTitles(wrapper)).toEqual([])
        expect(wrapper.text()).toContain('訂單編號order-b')
      })

      // 前一筆重新查詢的回應已被丟棄，order 是新訂單的 Pending：未檢查訂單是否切換，就會把舊訊息掛到新訂單上。
      it('[BW-PENDING-UNKNOWN-007] confirmPayment_WhenOrderSwitchedToPendingOrderDuringUnknownRefresh_KeepsNewOrderClean', async () => {
        const refreshA = createDeferred<MyOrderDetail>()
        vi.mocked(ordersApi.getMyOrderDetail)
          .mockResolvedValueOnce(buildPendingOrder({ id: 'order-a' }))
          .mockReturnValueOnce(refreshA.promise)
          .mockResolvedValue(buildPendingOrder({ id: 'order-b' }))
        vi.mocked(ordersApi.confirmOrder).mockRejectedValue(new RequestTimeoutError())
        const { wrapper, router } = await mountDetailPage('/orders/order-a')

        await pressAction(wrapper, '確認付款')
        await router.push('/orders/order-b')
        await flushPromises()
        refreshA.resolve(buildPaidOrder({ id: 'order-a' }))
        await flushPromises()

        expect(errorTitles(wrapper)).toEqual([])
        expect(ElMessage.success).not.toHaveBeenCalled()
        expect(wrapper.text()).toContain('訂單編號order-b')
        expect(wrapper.text()).toContain('待付款')
        expect(wrapper.text()).not.toContain('已付款')
        expect(isButtonDisabled(wrapper, '確認付款')).toBe(false)
        expect(isButtonDisabled(wrapper, '取消訂單')).toBe(false)
      })

      it('[BW-PENDING-013] confirmPayment_WhenUnmountedDuringUnknownRefresh_ShowsNothing', async () => {
        const refresh = createDeferred<MyOrderDetail>()
        vi.mocked(ordersApi.getMyOrderDetail)
          .mockResolvedValueOnce(buildPendingOrder())
          .mockReturnValueOnce(refresh.promise)
        vi.mocked(ordersApi.confirmOrder).mockRejectedValue(new RequestTimeoutError())
        const { wrapper } = await mountDetailPage()

        await pressAction(wrapper, '確認付款')
        wrapper.unmount()
        refresh.resolve(buildPaidOrder())
        await flushPromises()

        expect(ElMessage.success).not.toHaveBeenCalled()
      })
    })
  })

  // design.md 決策 2：卸載後才回來的回應不得寫入狀態或觸發提示，取消確認對話框不得殘留到下一頁。
  describe('待付款訂單的付款提示與倒數', () => {
    const NINE_AND_A_HALF_MINUTES_MS = 9 * 60_000 + 30_000

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(NOW)
    })

    afterEach(() => {
      vi.useRealTimers()
    })

    it('[BW-PAY-REMINDER-001] pendingOrder_ShowsPaymentReminderWithCountdown', async () => {
      const heldUntilUtc = heldUntilAfter(NINE_AND_A_HALF_MINUTES_MS)
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder({ heldUntilUtc }))
      const { wrapper } = await mountDetailPage()

      const reminder = wrapper.find('.payment-reminder')
      expect(reminder.exists()).toBe(true)
      expect(reminder.text()).toContain('請在期限內完成付款')
      expect(reminder.text()).toContain(`保留至 ${formatDateTimeWithWeekday(heldUntilUtc)}`)
      expect(reminder.find('[role="timer"]').text()).toBe('09:30')
      expect(isButtonDisabled(wrapper, '確認付款')).toBe(false)

      await vi.advanceTimersByTimeAsync(1000)
      expect(reminder.find('[role="timer"]').text()).toBe('09:29')

      // 剩餘時間每秒改變：提示區若是會主動公告的區域，螢幕閱讀器會每秒朗讀。
      const announcingSelector = '[role="alert"], [role="status"], [aria-live="polite"], [aria-live="assertive"]'
      expect(reminder.element.closest(announcingSelector)).toBeNull()
      expect(reminder.find(announcingSelector).exists()).toBe(false)
    })

    it('[BW-PAY-REMINDER-002] pendingOrder_WhenRemounted_ShowsRemainingFromHeldUntil', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(
        buildPendingOrder({ heldUntilUtc: heldUntilAfter(NINE_AND_A_HALF_MINUTES_MS) }),
      )
      const first = await mountDetailPage()
      first.wrapper.unmount()
      await vi.advanceTimersByTimeAsync(3 * 60_000)

      const { wrapper } = await mountDetailPage()

      expect(wrapper.find('.payment-reminder').exists()).toBe(true)
      expect(wrapper.find('.payment-reminder [role="timer"]').text()).toBe('06:30')
    })

    it.each(['Paid', 'Cancelled', 'Expired'])(
      '[BW-PAY-REMINDER-003] nonPendingOrStaleOrder_DoesNotShowPaymentReminder：操作後變為 %s',
      async (status) => {
        vi.mocked(ordersApi.getMyOrderDetail)
          .mockResolvedValueOnce(buildPendingOrder())
          .mockResolvedValueOnce(buildPendingOrder({ status }))
        vi.mocked(ordersApi.confirmOrder).mockResolvedValue()
        const { wrapper } = await mountDetailPage()
        expect(wrapper.find('.payment-reminder').exists()).toBe(true)

        await findButton(wrapper, '確認付款')!.trigger('click')
        await flushPromises()

        expect(wrapper.find('.payment-reminder').exists()).toBe(false)
        expect(wrapper.find('[role="timer"]').exists()).toBe(false)
      },
    )

    it('[BW-PAY-REMINDER-003] nonPendingOrStaleOrder_DoesNotShowPaymentReminder：操作後重新查詢失敗', async () => {
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildPendingOrder())
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      vi.mocked(ordersApi.confirmOrder).mockResolvedValue()
      const { wrapper } = await mountDetailPage()
      expect(wrapper.find('.payment-reminder').exists()).toBe(true)

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()

      expect(wrapper.find('.payment-reminder').exists()).toBe(false)
      expect(wrapper.find('[role="timer"]').exists()).toBe(false)
    })

    it('[BW-PAY-REMINDER-005] switchOrder_CountsDownNewOrderOnly', async () => {
      const detailB = createDeferred<MyOrderDetail>()
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation((id) =>
        id === 'order-a'
          ? Promise.resolve(buildPendingOrder({ id, heldUntilUtc: heldUntilAfter(60_000) }))
          : detailB.promise,
      )
      const { wrapper, router } = await mountDetailPage('/orders/order-a')
      expect(wrapper.find('.payment-reminder').exists()).toBe(true)
      expect(wrapper.find('[role="timer"]').text()).toBe('01:00')

      await router.push('/orders/order-b')
      await flushPromises()
      expect(wrapper.find('[role="timer"]').exists()).toBe(false)

      detailB.resolve(buildPendingOrder({ id: 'order-b', heldUntilUtc: heldUntilAfter(5 * 60_000) }))
      await flushPromises()
      expect(wrapper.find('[role="timer"]').text()).toBe('05:00')
      await vi.advanceTimersByTimeAsync(1000)
      expect(wrapper.find('[role="timer"]').text()).toBe('04:59')
    })

    it('[BW-HOLD-EXPIRY-002] countdownExpired_ReplacesReminderTextAndRemainingTime', async () => {
      const heldUntilUtc = heldUntilAfter(1000)
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder({ heldUntilUtc }))
      const { wrapper } = await mountDetailPage()
      expect(wrapper.find('.payment-reminder').exists()).toBe(true)

      await vi.advanceTimersByTimeAsync(1000)

      const reminderText = wrapper.find('.payment-reminder').text()
      expect(reminderText).toContain('付款期限已到')
      expect(reminderText).not.toContain('請在期限內完成付款')
      expect(reminderText).toContain(`保留至 ${formatDateTimeWithWeekday(heldUntilUtc)}`)
      expect(wrapper.find('[role="timer"]').exists()).toBe(false)
    })
  })

  // 規格要求歸零後 3 秒內查詢一次、且不由前端自行改狀態；以下一律以明細 API 的呼叫次數判斷。
  describe('付款期限到達時由伺服器決定狀態', () => {
    const HELD_MS = 5000
    const WITHIN_SPEC_LIMIT_MS = 3000

    function buildExpiringOrder(overrides: Partial<MyOrderDetail> = {}): MyOrderDetail {
      return buildPendingOrder({ heldUntilUtc: heldUntilAfter(HELD_MS), ...overrides })
    }

    beforeEach(() => {
      vi.useFakeTimers()
      vi.setSystemTime(NOW)
    })

    afterEach(() => {
      ElMessageBox.close()
      vi.useRealTimers()
      document.body.innerHTML = ''
    })

    it('[BW-HOLD-EXPIRY-001] countdownExpired_WhenServerReturnsExpired_ShowsExpired', async () => {
      const refetch = createDeferred<MyOrderDetail>()
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildExpiringOrder())
        .mockReturnValueOnce(refetch.promise)
      const { wrapper } = await mountDetailPage()

      await vi.advanceTimersByTimeAsync(HELD_MS - 1)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(1)

      await vi.advanceTimersByTimeAsync(1 + WITHIN_SPEC_LIMIT_MS)
      expect(vi.mocked(ordersApi.getMyOrderDetail).mock.calls).toEqual([['order-1'], ['order-1']])
      expect(wrapper.text()).toContain('待付款')
      expect(wrapper.text()).not.toContain('已逾時')

      refetch.resolve(buildExpiringOrder({ status: 'Expired' }))
      await flushPromises()

      expect(wrapper.text()).toContain('已逾時')
      expect(wrapper.find('.payment-reminder').exists()).toBe(false)
      expectNoPendingActions(wrapper)
    })

    it('[BW-HOLD-EXPIRY-002] countdownExpired_WhenServerStillPending_RefetchesOnlyOnce', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async () => buildExpiringOrder())
      const { wrapper } = await mountDetailPage()

      await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(60_000)

      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
      expect(wrapper.text()).toContain('付款期限已到')
      expect(wrapper.find('[role="timer"]').exists()).toBe(false)
      expect(isButtonDisabled(wrapper, '確認付款')).toBe(false)
      expect(isButtonDisabled(wrapper, '取消訂單')).toBe(false)
    })

    it('[BW-HOLD-EXPIRY-002] countdownExpired_WhenActionFailsAfterAutoRefetch_DoesNotAutoRefetchAgain', async () => {
      vi.mocked(ordersApi.confirmOrder).mockRejectedValue(new ApiError(409, { detail: '付款被拒' }))
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async () => buildExpiringOrder())
      const { wrapper } = await mountDetailPage()
      await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)

      await findButton(wrapper, '確認付款')!.trigger('click')
      await vi.advanceTimersByTimeAsync(60_000)

      // 多出的一次是操作後的重新查詢。
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(3)
    })

    it('[BW-HOLD-EXPIRY-003] initialLoad_WhenAlreadyExpiredButPending_RefetchesOnce', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async () =>
        buildPendingOrder({ heldUntilUtc: heldUntilAfter(-60_000) }),
      )
      const { wrapper } = await mountDetailPage()
      expect(wrapper.text()).toContain('付款期限已到')

      await vi.advanceTimersByTimeAsync(WITHIN_SPEC_LIMIT_MS)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
      await vi.advanceTimersByTimeAsync(60_000)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
    })

    const actionCases = [
      { button: '確認付款', api: 'confirmOrder', finalStatus: 'Paid' },
      { button: '取消訂單', api: 'cancelOrder', finalStatus: 'Cancelled' },
    ] as const

    it.each(actionCases)(
      '[BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：$button 成功後不再自動查詢',
      async ({ button, api, finalStatus }) => {
        const actionCall = createDeferred<void>()
        vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as never)
        vi.mocked(ordersApi[api]).mockReturnValue(actionCall.promise)
        vi.mocked(ordersApi.getMyOrderDetail)
          .mockResolvedValueOnce(buildExpiringOrder())
          .mockImplementation(async () => buildExpiringOrder({ status: finalStatus }))
        const { wrapper } = await mountDetailPage()
        await findButton(wrapper, button)!.trigger('click')

        await vi.advanceTimersByTimeAsync(HELD_MS + 10_000)
        expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(1)

        actionCall.resolve()
        await vi.advanceTimersByTimeAsync(10_000)

        expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
        expect(wrapper.find('.payment-reminder').exists()).toBe(false)
      },
    )

    it.each(actionCases)(
      '[BW-HOLD-EXPIRY-004] countdownExpired_WhileConfirming_WaitsForActionToFinish：$button 失敗且仍待付款時查詢一次並保留失敗訊息',
      async ({ button, api }) => {
        const actionCall = createDeferred<void>()
        vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as never)
        vi.mocked(ordersApi[api]).mockReturnValue(actionCall.promise)
        vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async () => buildExpiringOrder())
        const { wrapper } = await mountDetailPage()
        await findButton(wrapper, button)!.trigger('click')

        await vi.advanceTimersByTimeAsync(HELD_MS + 10_000)
        expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(1)

        actionCall.reject(new ApiError(409, { detail: '操作被拒' }))
        await vi.advanceTimersByTimeAsync(60_000)

        // 初次載入、操作後的重新查詢、到期自動查詢各一次。
        expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(3)
        expect(wrapper.text()).toContain('操作被拒')
      },
    )

    // 歸零到自動查詢之間有 2 秒延遲，買家可能剛好在這段時間按下付款；這次操作不能把唯一一次自動查詢用掉。
    it('[BW-HOLD-EXPIRY-004] countdownExpired_WhenActionFailsDuringDelay_StillRefetchesOnce', async () => {
      const actionCall = createDeferred<void>()
      vi.mocked(ordersApi.confirmOrder).mockReturnValue(actionCall.promise)
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async () => buildExpiringOrder())
      const { wrapper } = await mountDetailPage()

      await vi.advanceTimersByTimeAsync(HELD_MS + 500)
      await findButton(wrapper, '確認付款')!.trigger('click')
      await vi.advanceTimersByTimeAsync(10_000)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(1)

      actionCall.reject(new ApiError(409, { detail: '付款被拒' }))
      await vi.advanceTimersByTimeAsync(60_000)

      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(3)
      expect(wrapper.text()).toContain('付款被拒')
    })

    it('[BW-HOLD-EXPIRY-004] countdownExpired_WhileRefreshing_WaitsForRefresh', async () => {
      const manualRefresh = createDeferred<MyOrderDetail>()
      vi.mocked(ordersApi.confirmOrder).mockResolvedValue()
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildExpiringOrder())
        .mockRejectedValueOnce(new TypeError('Failed to fetch'))
        .mockReturnValueOnce(manualRefresh.promise)
        .mockImplementation(async () => buildExpiringOrder())
      const { wrapper } = await mountDetailPage()
      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()
      await findButton(wrapper, '重新整理')!.trigger('click')

      await vi.advanceTimersByTimeAsync(HELD_MS + 10_000)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(3)

      manualRefresh.resolve(buildExpiringOrder())
      await vi.advanceTimersByTimeAsync(60_000)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(4)
    })

    // 用真實的 ElMessageBox：要驗證的正是「程式關閉對話框」不會被當成買家按了確認。
    it('[BW-HOLD-EXPIRY-005] countdownExpired_WhileCancelDialogOpen_ClosesDialogWithoutCancelling', async () => {
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildExpiringOrder())
        .mockImplementation(async () => buildExpiringOrder({ status: 'Expired' }))
      const { wrapper } = await mountDetailPage()
      await findButton(wrapper, '取消訂單')!.trigger('click')
      await vi.advanceTimersByTimeAsync(1000)
      expect(document.body.querySelector<HTMLElement>('.el-overlay')?.style.display).not.toBe('none')
      expect(document.body.textContent).toContain('取消後座位將釋出，且無法復原。')

      await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)

      expect(wrapper.text()).toContain('已逾時')
      const overlay = document.body.querySelector<HTMLElement>('.el-overlay')
      expect(overlay === null || overlay.style.display === 'none').toBe(true)
      expect(ordersApi.cancelOrder).not.toHaveBeenCalled()
    })

    // 按下對話框的確認到收到結果之間有關閉動畫；這段時間訂單若已逾時，就不能再送出取消。
    it('[BW-HOLD-EXPIRY-005] cancelConfirmed_AfterOrderExpired_DoesNotCallCancelApi', async () => {
      const dialog = createDeferred<unknown>()
      vi.spyOn(ElMessageBox, 'confirm').mockReturnValue(dialog.promise as never)
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildExpiringOrder())
        .mockImplementation(async () => buildExpiringOrder({ status: 'Expired' }))
      const { wrapper } = await mountDetailPage()
      await findButton(wrapper, '取消訂單')!.trigger('click')
      await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)
      expect(wrapper.text()).toContain('已逾時')

      dialog.resolve('confirm')
      await flushPromises()

      expect(ordersApi.cancelOrder).not.toHaveBeenCalled()
    })

    it('[BW-HOLD-EXPIRY-006] countdownExpired_WhenRefetchFails_ShowsErrorAndRefreshAction', async () => {
      const closeSpy = vi.spyOn(ElMessageBox, 'close')
      vi.mocked(ordersApi.getMyOrderDetail)
        .mockResolvedValueOnce(buildExpiringOrder())
        .mockRejectedValue(new TypeError('Failed to fetch'))
      const { wrapper } = await mountDetailPage()

      await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)

      expect(wrapper.text()).toContain('載入訂單明細失敗')
      expect(findButton(wrapper, '重新整理')).toBeDefined()
      expect(wrapper.find('.payment-reminder').exists()).toBe(false)
      expectNoPendingActions(wrapper)
      // 操作按鈕已因資料可能過時而隱藏，開啟中的取消對話框也不能留著讓買家送出。
      expect(closeSpy).toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(60_000)
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(2)
    })

    it('[BW-PAY-REMINDER-005] unmount_BeforeExpiry_DoesNotRefetch', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async () => buildExpiringOrder())
      const { wrapper } = await mountDetailPage()

      wrapper.unmount()
      await vi.advanceTimersByTimeAsync(HELD_MS + 60_000)

      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(1)
    })

    it('[BW-PAY-REMINDER-005] unmount_DuringRefetchDelay_DoesNotRefetch', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async () => buildExpiringOrder())
      const { wrapper } = await mountDetailPage()
      await vi.advanceTimersByTimeAsync(HELD_MS + 500)
      expect(wrapper.text()).toContain('付款期限已到')

      wrapper.unmount()
      expect(vi.getTimerCount()).toBe(0)
      await vi.advanceTimersByTimeAsync(60_000)

      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(1)
    })

    // 兩筆期限相同：只看期限或到期旗標的變化，會漏掉切換後的新訂單。
    it('switchOrder_AfterFirstOrderAutoRefetched_NewOrderStillRefetchesOnce', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async (id) => buildExpiringOrder({ id }))
      const { router } = await mountDetailPage('/orders/order-a')
      await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)
      expect(vi.mocked(ordersApi.getMyOrderDetail).mock.calls).toEqual([['order-a'], ['order-a']])

      await router.push('/orders/order-b')
      await vi.advanceTimersByTimeAsync(60_000)

      expect(vi.mocked(ordersApi.getMyOrderDetail).mock.calls.slice(2)).toEqual([['order-b'], ['order-b']])
    })

    it('switchOrder_DuringRefetchDelay_DoesNotRefetchOldOrder', async () => {
      vi.mocked(ordersApi.getMyOrderDetail).mockImplementation(async (id) =>
        buildPendingOrder({ id, heldUntilUtc: heldUntilAfter(id === 'order-a' ? HELD_MS : 10 * 60_000) }),
      )
      const { wrapper, router } = await mountDetailPage('/orders/order-a')
      await vi.advanceTimersByTimeAsync(HELD_MS + 500)
      expect(wrapper.text()).toContain('付款期限已到')

      await router.push('/orders/order-b')
      await vi.advanceTimersByTimeAsync(60_000)

      expect(vi.mocked(ordersApi.getMyOrderDetail).mock.calls).toEqual([['order-a'], ['order-b']])
      expect(wrapper.text()).not.toContain('付款期限已到')
    })

    // 到期自動查詢不經過操作或手動重新整理，結果不明的訊息若不在這裡移除，會和已確定的狀態並存。
    describe('結果不明的訊息與之後的自動查詢', () => {
      const PAYMENT_UNKNOWN = '未收到付款結果，付款可能已完成。請稍後重新整理頁面確認訂單狀態，再決定是否重新付款。'
      const CANCEL_UNKNOWN = '未收到取消結果，訂單可能已取消。請稍後重新整理頁面確認訂單狀態，再決定是否再次取消。'
      const unknownCases = [
        { button: '確認付款', api: 'confirmOrder', message: PAYMENT_UNKNOWN, status: 'Paid', statusText: '已付款' },
        { button: '確認付款', api: 'confirmOrder', message: PAYMENT_UNKNOWN, status: 'Expired', statusText: '已逾時' },
        { button: '取消訂單', api: 'cancelOrder', message: CANCEL_UNKNOWN, status: 'Cancelled', statusText: '已取消' },
        { button: '取消訂單', api: 'cancelOrder', message: CANCEL_UNKNOWN, status: 'Expired', statusText: '已逾時' },
      ] as const

      function errorTitles(wrapper: Awaited<ReturnType<typeof mountDetailPage>>['wrapper']): string[] {
        return wrapper.findAll('.el-alert--error .el-alert__title').map((title) => title.text())
      }

      async function pressAction(wrapper: Awaited<ReturnType<typeof mountDetailPage>>['wrapper'], button: string) {
        await findButton(wrapper, button)!.trigger('click')
        await flushPromises()
      }

      beforeEach(() => {
        vi.spyOn(ElMessageBox, 'confirm').mockResolvedValue('confirm' as never)
      })

      it.each(unknownCases)(
        '[BW-PENDING-UNKNOWN-006] autoRefetch_WhenOrderNoLongerPending_RemovesUnknownMessage（$button，$status）',
        async ({ button, api, message, status, statusText }) => {
          vi.mocked(ordersApi.getMyOrderDetail)
            .mockResolvedValueOnce(buildExpiringOrder())
            .mockResolvedValueOnce(buildExpiringOrder())
            .mockResolvedValue(status === 'Paid' ? buildPaidOrder() : buildExpiringOrder({ status }))
          vi.mocked(ordersApi[api]).mockRejectedValue(new RequestTimeoutError())
          const { wrapper } = await mountDetailPage()
          await pressAction(wrapper, button)
          expect(errorTitles(wrapper)).toEqual([message])

          await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)

          expect(wrapper.text()).toContain(statusText)
          expect(errorTitles(wrapper)).toEqual([])
          expect(ElMessage.success).not.toHaveBeenCalled()
          expect(ordersApi[api]).toHaveBeenCalledTimes(1)
        },
      )

      it.each(
        actionCases.flatMap((testCase) => [
          { ...testCase, outcome: '仍為 Pending' },
          { ...testCase, outcome: '查詢失敗' },
        ]),
      )(
        '[BW-PENDING-UNKNOWN-008] autoRefetch_WhenStillUnconfirmed_KeepsUnknownMessage（$button，$outcome）',
        async ({ button, api, outcome }) => {
          const detail = vi.mocked(ordersApi.getMyOrderDetail)
            .mockResolvedValueOnce(buildExpiringOrder())
            .mockResolvedValueOnce(buildExpiringOrder())
          if (outcome === '查詢失敗') detail.mockRejectedValue(new TypeError('Failed to fetch'))
          else detail.mockResolvedValue(buildExpiringOrder())
          vi.mocked(ordersApi[api]).mockRejectedValue(new RequestTimeoutError())
          const { wrapper } = await mountDetailPage()
          await pressAction(wrapper, button)

          await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)

          expect(ordersApi.getMyOrderDetail).toHaveBeenCalledTimes(3)
          expect(errorTitles(wrapper)).toContain(api === 'confirmOrder' ? PAYMENT_UNKNOWN : CANCEL_UNKNOWN)
          expect(ordersApi[api]).toHaveBeenCalledTimes(1)
        },
      )

      it.each(actionCases)(
        '[BW-PENDING-UNKNOWN-009] autoRefetch_WhenActionExplicitlyFailed_KeepsFailureMessage（$button）',
        async ({ button, api }) => {
          vi.mocked(ordersApi.getMyOrderDetail)
            .mockResolvedValueOnce(buildExpiringOrder())
            .mockResolvedValueOnce(buildExpiringOrder())
            .mockResolvedValue(buildExpiringOrder({ status: 'Expired' }))
          vi.mocked(ordersApi[api]).mockRejectedValue(new ApiError(409, { detail: '操作被拒' }))
          const { wrapper } = await mountDetailPage()
          await pressAction(wrapper, button)

          await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)

          expect(wrapper.text()).toContain('已逾時')
          expect(errorTitles(wrapper)).toEqual(['操作被拒'])
          expect(ordersApi[api]).toHaveBeenCalledTimes(1)
        },
      )

      // 判斷依據若是另存的旗標而漏更新，會把後來的明確失敗訊息一起清掉。
      it('[BW-PENDING-UNKNOWN-009] autoRefetch_WhenExplicitFailureFollowsUnknownResult_KeepsFailureMessage', async () => {
        vi.mocked(ordersApi.getMyOrderDetail)
          .mockResolvedValueOnce(buildExpiringOrder())
          .mockResolvedValueOnce(buildExpiringOrder())
          .mockResolvedValueOnce(buildExpiringOrder())
          .mockResolvedValue(buildExpiringOrder({ status: 'Expired' }))
        vi.mocked(ordersApi.confirmOrder)
          .mockRejectedValueOnce(new RequestTimeoutError())
          .mockRejectedValue(new ApiError(409, { detail: '付款被拒' }))
        const { wrapper } = await mountDetailPage()
        await pressAction(wrapper, '確認付款')
        await pressAction(wrapper, '確認付款')

        await vi.advanceTimersByTimeAsync(HELD_MS + WITHIN_SPEC_LIMIT_MS)

        expect(wrapper.text()).toContain('已逾時')
        expect(errorTitles(wrapper)).toEqual(['付款被拒'])
      })
    })
  })

  describe('卸載', () => {
    it('確認付款未回應時卸載，之後回應不拋錯也不顯示成功提示', async () => {
      const confirmCall = createDeferred<void>()
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
      vi.mocked(ordersApi.confirmOrder).mockReturnValue(confirmCall.promise)
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '確認付款')!.trigger('click')
      await flushPromises()
      wrapper.unmount()

      confirmCall.resolve()
      await flushPromises()

      expect(ElMessage.success).not.toHaveBeenCalled()
      expect(ordersApi.getMyOrderDetail).toHaveBeenCalledOnce()
    })

    it('取消確認對話框開啟中卸載：關閉對話框，之後以 close 結束不呼叫取消 API', async () => {
      const dialog = createDeferred<unknown>()
      vi.spyOn(ElMessageBox, 'confirm').mockReturnValue(dialog.promise as never)
      const closeSpy = vi.spyOn(ElMessageBox, 'close')
      vi.mocked(ordersApi.getMyOrderDetail).mockResolvedValue(buildPendingOrder())
      const { wrapper } = await mountDetailPage()

      await findButton(wrapper, '取消訂單')!.trigger('click')
      await flushPromises()
      wrapper.unmount()
      expect(closeSpy).toHaveBeenCalled()

      dialog.reject('close')
      await flushPromises()

      expect(ordersApi.cancelOrder).not.toHaveBeenCalled()
    })
  })
})
