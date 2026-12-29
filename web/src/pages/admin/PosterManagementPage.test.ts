import { beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, mount, type VueWrapper } from '@vue/test-utils'
import ElementPlus, { ElDialog, ElMessage, ElPagination } from 'element-plus'
import { afterEach } from 'vitest'
import PosterManagementPage from './PosterManagementPage.vue'
import * as postersApi from '../../api/posters'
import { ApiError, RequestTimeoutError } from '../../api/httpClient'
import type { AdminPoster, PagedResult } from '../../types/apiResponses'
import { formatDateTimeDisplay } from '../../utils/compactDateTime'

vi.mock('../../api/posters')

const USAGE_TEXT =
  '下架海報只會隱藏圖片，用於處理不當或失效的海報。活動照常販售，已售出的票券不受影響；買家會看到沒有海報的樣式，之後可以恢復顯示。'
const EMPTY_TEXT = '目前沒有設定海報的活動。'
const UNKNOWN_TEXT = '未收到處理結果，請依最新清單確認海報狀態。'
const UNKNOWN_AND_LIST_FAILED_TEXT = '未收到處理結果，海報清單也更新失敗。請重新整理頁面，確認海報狀態後再操作。'

function buildPoster(overrides: Partial<AdminPoster> = {}): AdminPoster {
  return {
    eventId: 'event-1',
    title: '春季音樂會',
    startAtUtc: '2030-03-01T12:00:00Z',
    organizerName: '甲主辦',
    posterUrl: 'https://example.com/a.png',
    imageUrl: '/api/posters/image-1',
    isTakenDown: false,
    takenDownAtUtc: null,
    takenDownByDisplayName: null,
    takedownReason: null,
    ...overrides,
  }
}

const shownPoster = buildPoster()
const takenDownPoster = buildPoster({
  eventId: 'event-2',
  title: '秋季展覽',
  organizerName: '乙主辦',
  posterUrl: 'https://example.com/b.png',
  imageUrl: '/api/posters/image-2',
  isTakenDown: true,
  takenDownAtUtc: '2029-01-02T03:04:00Z',
  takenDownByDisplayName: '平台管理員甲',
  takedownReason: '圖片侵權',
})

function paged(items: AdminPoster[], overrides: Partial<PagedResult<AdminPoster>> = {}): PagedResult<AdminPoster> {
  return { items, page: 1, pageSize: 20, totalCount: items.length, ...overrides }
}

async function mountPage(): Promise<VueWrapper> {
  const wrapper = mount(PosterManagementPage, { global: { plugins: [ElementPlus] } })
  await flushPromises()
  return wrapper
}

const findRows = (wrapper: VueWrapper) => wrapper.findAll('.el-table__body tbody tr')
const findButtons = (wrapper: VueWrapper, text: string) => wrapper.findAll('button').filter((button) => button.text() === text)
const isDialogOpen = (wrapper: VueWrapper) => wrapper.findComponent(ElDialog).props('modelValue') === true
const dialogText = (wrapper: VueWrapper) => wrapper.find('.el-dialog').text()

async function click(wrapper: VueWrapper, text: string): Promise<void> {
  const buttons = findButtons(wrapper, text)
  expect(buttons.length, `按鈕「${text}」`).toBeGreaterThan(0)
  await buttons[0].trigger('click')
  await flushPromises()
}

async function openTakeDownAndFill(wrapper: VueWrapper, reason: string): Promise<void> {
  await click(wrapper, '下架海報')
  await wrapper.find('.el-dialog textarea').setValue(reason)
}

function spyOnMessages() {
  return {
    success: vi.spyOn(ElMessage, 'success').mockImplementation(() => ({ close: () => {} })),
    error: vi.spyOn(ElMessage, 'error').mockImplementation(() => ({ close: () => {} })),
    warning: vi.spyOn(ElMessage, 'warning').mockImplementation(() => ({ close: () => {} })),
  }
}

enableAutoUnmount(afterEach)

describe('PosterManagementPage 海報管理', () => {
  let messages: ReturnType<typeof spyOnMessages>
  let createObjectURL: ReturnType<typeof vi.fn<(blob: Blob) => string>>
  let revokeObjectURL: ReturnType<typeof vi.fn<(url: string) => void>>
  const createdUrls = () => createObjectURL.mock.results.map((result) => result.value as string)
  const revokedUrls = () => revokeObjectURL.mock.calls.map(([url]) => url)
  const imageSources = (wrapper: VueWrapper) => wrapper.findAll('img').map((image) => image.attributes('src'))

  beforeEach(() => {
    vi.restoreAllMocks()
    vi.mocked(postersApi.getPosters).mockReset().mockResolvedValue(paged([shownPoster, takenDownPoster]))
    vi.mocked(postersApi.takeDownPoster).mockReset().mockResolvedValue()
    vi.mocked(postersApi.restorePoster).mockReset().mockResolvedValue()
    vi.mocked(postersApi.getPosterImage).mockReset().mockResolvedValue(new Blob(['image']))
    let blobCount = 0
    createObjectURL = vi.fn<(blob: Blob) => string>(() => `blob:thumb-${++blobCount}`)
    revokeObjectURL = vi.fn<(url: string) => void>()
    // jsdom 沒有這兩個方法
    URL.createObjectURL = createObjectURL
    URL.revokeObjectURL = revokeObjectURL
    messages = spyOnMessages()
  })

  it('[AWU-POSTER-001] 顯示用途說明與各列資訊，依狀態提供按鈕', async () => {
    const wrapper = await mountPage()

    expect(wrapper.text()).toContain(USAGE_TEXT)
    const [shown, takenDown] = findRows(wrapper).map((row) => row.text())
    for (const text of ['春季音樂會', '甲主辦', formatDateTimeDisplay(shownPoster.startAtUtc, Date.now()).text,
      'https://example.com/a.png', '顯示中', '下架海報']) {
      expect(shown).toContain(text)
    }
    expect(shown).not.toContain('已下架')
    expect(shown).not.toContain('恢復顯示')
    for (const text of ['秋季展覽', '乙主辦', 'https://example.com/b.png', '已下架', '平台管理員甲', '圖片侵權',
      formatDateTimeDisplay(takenDownPoster.takenDownAtUtc, Date.now()).text, '恢復顯示']) {
      expect(takenDown).toContain(text)
    }
    expect(takenDown).not.toContain('下架海報')
  })

  it('[AWU-POSTER-001] 縮圖不送出 Referer 且延遲載入', async () => {
    const wrapper = await mountPage()

    const images = wrapper.findAll('img')
    expect(images.map((image) => image.attributes('src'))).toEqual(['/api/posters/image-1', 'blob:thumb-1'])
    for (const image of images) {
      expect(image.attributes('referrerpolicy')).toBe('no-referrer')
      expect(image.attributes('loading')).toBe('lazy')
      // WebKit 在設定 src 當下就發出請求，晚於 src 設定的屬性對該次請求無效。
      const attributeNames = image.element.getAttributeNames()
      expect(attributeNames.indexOf('referrerpolicy')).toBeLessThan(attributeNames.indexOf('src'))
      expect(attributeNames.indexOf('loading')).toBeLessThan(attributeNames.indexOf('src'))
    }
  })

  it('[AWU-POSTER-002] 下架成功後關閉對話框、重新查詢目前頁，狀態變為已下架', async () => {
    vi.mocked(postersApi.getPosters)
      .mockResolvedValueOnce(paged([shownPoster]))
      .mockResolvedValueOnce(paged([{ ...takenDownPoster, eventId: 'event-1' }]))
    const wrapper = await mountPage()

    await openTakeDownAndFill(wrapper, '不當圖片')
    expect(dialogText(wrapper)).toContain('春季音樂會')
    expect(dialogText(wrapper)).toContain(USAGE_TEXT)
    await click(wrapper, '確認下架')

    expect(postersApi.takeDownPoster).toHaveBeenCalledTimes(1)
    expect(postersApi.takeDownPoster).toHaveBeenCalledWith('event-1', '不當圖片')
    expect(isDialogOpen(wrapper)).toBe(false)
    expect(messages.success).toHaveBeenCalledWith('已下架海報')
    expect(vi.mocked(postersApi.getPosters).mock.calls).toEqual([[1], [1]])
    expect(findRows(wrapper)[0].text()).toContain('已下架')
  })

  it('[AWU-POSTER-002] 下架請求進行中按鈕停用，不能重複送出或關閉', async () => {
    let finish!: () => void
    vi.mocked(postersApi.takeDownPoster).mockReturnValue(new Promise<void>((resolve) => (finish = resolve)))
    const wrapper = await mountPage()
    await openTakeDownAndFill(wrapper, '不當圖片')

    await click(wrapper, '確認下架')
    await click(wrapper, '確認下架')

    expect(findButtons(wrapper, '確認下架')[0].attributes('disabled')).toBeDefined()
    expect(findButtons(wrapper, '取消')[0].attributes('disabled')).toBeDefined()
    for (const button of [...findButtons(wrapper, '下架海報'), ...findButtons(wrapper, '恢復顯示')]) {
      expect(button.attributes('disabled')).toBeDefined()
    }
    expect(postersApi.takeDownPoster).toHaveBeenCalledTimes(1)
    finish()
    await flushPromises()
  })

  it.each(['', '   \n '])('[AWU-POSTER-003] 原因為 %j 時顯示必填提示且不送出', async (reason) => {
    const wrapper = await mountPage()
    await openTakeDownAndFill(wrapper, reason)

    await click(wrapper, '確認下架')

    await vi.waitFor(() => expect(dialogText(wrapper)).toContain('請輸入下架原因'))
    expect(postersApi.takeDownPoster).not.toHaveBeenCalled()
    expect(isDialogOpen(wrapper)).toBe(true)
  })

  it('[AWU-POSTER-004] 恢復顯示經確認後呼叫 API 一次並重新查詢', async () => {
    const wrapper = await mountPage()

    await click(wrapper, '恢復顯示')
    expect(dialogText(wrapper)).toContain('秋季展覽')
    expect(dialogText(wrapper)).toContain('買家會重新看到這張海報')
    expect(postersApi.restorePoster).not.toHaveBeenCalled()
    await click(wrapper, '確認恢復')

    expect(postersApi.restorePoster).toHaveBeenCalledTimes(1)
    expect(postersApi.restorePoster).toHaveBeenCalledWith('event-2')
    expect(messages.success).toHaveBeenCalledWith('已恢復顯示海報')
    expect(postersApi.getPosters).toHaveBeenCalledTimes(2)
    expect(isDialogOpen(wrapper)).toBe(false)
  })

  it('[AWU-POSTER-004] 取消恢復時不呼叫 API', async () => {
    const wrapper = await mountPage()

    await click(wrapper, '恢復顯示')
    await click(wrapper, '取消')

    expect(isDialogOpen(wrapper)).toBe(false)
    expect(postersApi.restorePoster).not.toHaveBeenCalled()
    expect(postersApi.getPosters).toHaveBeenCalledTimes(1)
  })

  const operations = [
    { name: '下架', api: 'takeDownPoster', start: async (w: VueWrapper) => {
      await openTakeDownAndFill(w, '不當圖片')
      await click(w, '確認下架')
    } },
    { name: '恢復', api: 'restorePoster', start: async (w: VueWrapper) => {
      await click(w, '恢復顯示')
      await click(w, '確認恢復')
    } },
  ] as const

  const rejections = operations.flatMap((operation) => [409, 404].map((status) => ({ ...operation, status })))

  it.each(rejections)('[AWU-POSTER-005] $name回 $status 時顯示原因、關閉對話框並重新查詢', async ({ api, status, start }) => {
    vi.mocked(postersApi[api]).mockRejectedValue(new ApiError(status, { detail: '這個活動的海報狀態已改變。' }))
    const wrapper = await mountPage()

    await start(wrapper)

    expect(messages.error).toHaveBeenCalledWith('這個活動的海報狀態已改變。')
    expect(isDialogOpen(wrapper)).toBe(false)
    expect(postersApi.getPosters).toHaveBeenCalledTimes(2)
  })

  it('[AWU-POSTER-006] 下架回 500 時顯示原因、保留對話框與原因，可再次送出', async () => {
    vi.mocked(postersApi.takeDownPoster).mockRejectedValueOnce(new ApiError(500, { detail: '伺服器發生錯誤' }))
    const wrapper = await mountPage()
    await openTakeDownAndFill(wrapper, '不當圖片')

    await click(wrapper, '確認下架')

    expect(isDialogOpen(wrapper)).toBe(true)
    expect(dialogText(wrapper)).toContain('伺服器發生錯誤')
    expect((wrapper.find('.el-dialog textarea').element as HTMLTextAreaElement).value).toBe('不當圖片')
    expect(postersApi.getPosters).toHaveBeenCalledTimes(1)
    await click(wrapper, '確認下架')
    expect(postersApi.takeDownPoster).toHaveBeenCalledTimes(2)
    expect(isDialogOpen(wrapper)).toBe(false)
  })

  it('[AWU-POSTER-007] 縮圖載入失敗只影響該列，網址與按鈕仍可使用', async () => {
    const wrapper = await mountPage()

    await findRows(wrapper)[0].find('img').trigger('error')

    const [first, second] = findRows(wrapper)
    expect(first.text()).toContain('圖片無法載入')
    expect(first.text()).toContain('https://example.com/a.png')
    expect(first.find('button').attributes('disabled')).toBeUndefined()
    expect(second.text()).not.toContain('圖片無法載入')
    expect(second.find('img').exists()).toBe(true)
  })

  it('[AWU-POSTER-012] 尚未存到本站時顯示文字、沒有圖片元素，網址與按鈕仍可使用', async () => {
    vi.mocked(postersApi.getPosters).mockResolvedValue(
      paged([{ ...shownPoster, imageUrl: null }, { ...takenDownPoster, imageUrl: null }]),
    )
    const wrapper = await mountPage()

    for (const row of findRows(wrapper)) {
      expect(row.text()).toContain('圖片沒有存到本站，買家看不到')
      expect(row.find('img').exists()).toBe(false)
      expect(row.find('button').attributes('disabled')).toBeUndefined()
    }
    expect(findRows(wrapper)[0].text()).toContain('https://example.com/a.png')
    expect(postersApi.getPosterImage).not.toHaveBeenCalled()
  })

  it('[AWU-POSTER-013] 已下架者以管理員身分讀取、顯示中者用公開網址，都不使用原始網址', async () => {
    const wrapper = await mountPage()

    expect(postersApi.getPosterImage).toHaveBeenCalledTimes(1)
    expect(postersApi.getPosterImage).toHaveBeenCalledWith('event-2')
    expect(imageSources(wrapper)).toEqual(['/api/posters/image-1', 'blob:thumb-1'])
  })

  it('[AWU-POSTER-007] 已下架的圖片讀取失敗只影響該列', async () => {
    vi.mocked(postersApi.getPosterImage).mockRejectedValue(new ApiError(500, null))
    const wrapper = await mountPage()

    const [shown, takenDown] = findRows(wrapper)
    expect(takenDown.text()).toContain('圖片無法載入')
    expect(takenDown.find('img').exists()).toBe(false)
    expect(takenDown.find('button').attributes('disabled')).toBeUndefined()
    expect(shown.text()).not.toContain('圖片無法載入')
    expect(shown.find('img').attributes('src')).toBe('/api/posters/image-1')
  })

  it('[AWU-POSTER-014] 重新載入時釋放先前的圖片資源，離開頁面時釋放目前的', async () => {
    const wrapper = await mountPage()

    await click(wrapper, '恢復顯示')
    await click(wrapper, '確認恢復')

    expect(createdUrls()).toEqual(['blob:thumb-1', 'blob:thumb-2'])
    expect(revokedUrls()).toEqual(['blob:thumb-1'])
    expect(imageSources(wrapper)).toContain('blob:thumb-2')

    wrapper.unmount()
    expect(revokedUrls()).toEqual(['blob:thumb-1', 'blob:thumb-2'])
  })

  it('[AWU-POSTER-014] 讀取中重新載入時，較早的結果不覆蓋新清單且不留下資源', async () => {
    let resolveStale!: (blob: Blob) => void
    vi.mocked(postersApi.getPosterImage)
      .mockReturnValueOnce(new Promise<Blob>((resolve) => (resolveStale = resolve)))
      .mockResolvedValue(new Blob(['new']))
    const wrapper = await mountPage()

    await click(wrapper, '恢復顯示')
    await click(wrapper, '確認恢復')
    resolveStale(new Blob(['old']))
    await flushPromises()

    expect(createdUrls()).toEqual(['blob:thumb-1'])
    expect(imageSources(wrapper)).toContain('blob:thumb-1')
    wrapper.unmount()
    expect(revokedUrls()).toEqual(createdUrls())
  })

  it('[AWU-POSTER-014] 讀取中離開頁面時，晚到的結果不建立圖片資源', async () => {
    let resolveStale!: (blob: Blob) => void
    vi.mocked(postersApi.getPosterImage).mockReturnValue(new Promise<Blob>((resolve) => (resolveStale = resolve)))
    const wrapper = await mountPage()

    wrapper.unmount()
    resolveStale(new Blob(['old']))
    await flushPromises()

    expect(createObjectURL).not.toHaveBeenCalled()
  })

  it('[AWU-POSTER-014] 清單尚未回應就離開頁面時，不讀取圖片', async () => {
    let resolveList!: (result: PagedResult<AdminPoster>) => void
    vi.mocked(postersApi.getPosters).mockReturnValue(new Promise((resolve) => (resolveList = resolve)))
    const wrapper = await mountPage()

    wrapper.unmount()
    resolveList(paged([takenDownPoster]))
    await flushPromises()

    expect(postersApi.getPosterImage).not.toHaveBeenCalled()
  })

  it('[AWU-POSTER-015] 已下架的站內路徑海報直接顯示，不呼叫管理員端點', async () => {
    vi.mocked(postersApi.getPosters).mockResolvedValue(
      paged([{ ...takenDownPoster, posterUrl: '/posters/a.jpg', imageUrl: '/posters/a.jpg' }]),
    )
    const wrapper = await mountPage()

    const image = wrapper.get('img')
    expect(image.attributes('src')).toBe('/posters/a.jpg')
    expect(image.attributes('referrerpolicy')).toBe('no-referrer')
    expect(postersApi.getPosterImage).not.toHaveBeenCalled()
  })

  it('[AWU-POSTER-008] 網址、活動名稱與原因以原文顯示，網址不成為連結', async () => {
    vi.mocked(postersApi.getPosters).mockResolvedValue(
      paged([{ ...takenDownPoster, posterUrl: 'javascript:alert(1)', title: '<b>x</b>', takedownReason: '<i>y</i>' }]),
    )
    const wrapper = await mountPage()

    const row = findRows(wrapper)[0]
    expect(row.text()).toContain('javascript:alert(1)')
    expect(row.text()).toContain('<b>x</b>')
    expect(row.text()).toContain('<i>y</i>')
    expect(wrapper.findAll('[href="javascript:alert(1)"]')).toHaveLength(0)
    expect(row.findAll('b, i, a')).toHaveLength(0)
  })

  it('[AWU-POSTER-009] 第 1 頁較早的查詢較晚回應時，不覆蓋第 2 頁', async () => {
    const pageOne = paged([shownPoster], { totalCount: 25 })
    let resolveStale!: (result: PagedResult<AdminPoster>) => void
    vi.mocked(postersApi.getPosters)
      .mockResolvedValueOnce(pageOne)
      .mockReturnValueOnce(new Promise((resolve) => (resolveStale = resolve)))
      .mockResolvedValueOnce(paged([takenDownPoster], { page: 2, totalCount: 25 }))
    const wrapper = await mountPage()
    const pagination = wrapper.findComponent(ElPagination)

    // 第 1 頁的重新查詢尚未回應時換到第 2 頁
    pagination.vm.$emit('current-change', 1)
    pagination.vm.$emit('current-change', 2)
    await flushPromises()
    resolveStale(pageOne)
    await flushPromises()

    expect(vi.mocked(postersApi.getPosters).mock.calls).toEqual([[1], [1], [2]])
    expect(findRows(wrapper)).toHaveLength(1)
    expect(findRows(wrapper)[0].text()).toContain('秋季展覽')
    expect(wrapper.findComponent(ElPagination).props('currentPage')).toBe(2)
  })

  it('[AWU-POSTER-009] 第 1 頁較早的查詢較晚失敗時，第 2 頁的清單與頁碼保留且不顯示錯誤', async () => {
    let rejectStale!: (error: unknown) => void
    vi.mocked(postersApi.getPosters)
      .mockResolvedValueOnce(paged([shownPoster], { totalCount: 25 }))
      .mockReturnValueOnce(new Promise((_, reject) => (rejectStale = reject)))
      .mockResolvedValueOnce(paged([takenDownPoster], { page: 2, totalCount: 25 }))
    const wrapper = await mountPage()
    const pagination = wrapper.findComponent(ElPagination)

    pagination.vm.$emit('current-change', 1)
    pagination.vm.$emit('current-change', 2)
    await flushPromises()
    rejectStale(new ApiError(500, { detail: '過期查詢的錯誤' }))
    await flushPromises()

    expect(wrapper.text()).not.toContain('過期查詢的錯誤')
    expect(findRows(wrapper)[0].text()).toContain('秋季展覽')
    expect(wrapper.findComponent(ElPagination).props('currentPage')).toBe(2)
  })

  it.each([
    [20, false],
    [21, true],
  ])('[AWU-POSTER-009] 共 %i 筆時是否顯示分頁為 %s', async (totalCount, isShown) => {
    vi.mocked(postersApi.getPosters).mockResolvedValue(paged([shownPoster], { totalCount }))
    const wrapper = await mountPage()

    expect(wrapper.findComponent(ElPagination).exists()).toBe(isShown)
  })

  it('[AWU-POSTER-010] 查詢失敗顯示錯誤與重試，重試回空清單才顯示空清單文字', async () => {
    vi.mocked(postersApi.getPosters)
      .mockRejectedValueOnce(new ApiError(500, { detail: '查詢出錯' }))
      .mockResolvedValueOnce(paged([]))
    const wrapper = await mountPage()

    expect(wrapper.text()).toContain('查詢出錯')
    expect(wrapper.text()).not.toContain(EMPTY_TEXT)
    await click(wrapper, '重試')

    expect(wrapper.text()).toContain(EMPTY_TEXT)
    expect(wrapper.text()).not.toContain('查詢出錯')
    expect(findButtons(wrapper, '重試')).toHaveLength(0)
  })

  const unknownResults = [
    { kind: '逾時', error: () => new RequestTimeoutError() },
    { kind: '網路中斷', error: () => new TypeError('Failed to fetch') },
    { kind: '502', error: () => new ApiError(502, null) },
    { kind: '504', error: () => new ApiError(504, null) },
  ]
  const unknownCases = operations.flatMap((operation) => unknownResults.map((result) => ({ ...operation, ...result })))

  it.each(unknownCases)('[AWU-WRITE-UNKNOWN-006] $name遇$kind：關閉對話框、重新查詢目前頁並請使用者確認', async ({ api, error, start }) => {
    vi.mocked(postersApi[api]).mockRejectedValue(error())
    const wrapper = await mountPage()

    await start(wrapper)

    expect(isDialogOpen(wrapper)).toBe(false)
    expect(postersApi.getPosters).toHaveBeenCalledTimes(2)
    expect(messages.warning).toHaveBeenCalledWith(UNKNOWN_TEXT)
    expect(messages.error).not.toHaveBeenCalled()
    expect(postersApi[api]).toHaveBeenCalledTimes(1)
  })

  it.each(operations)('[AWU-WRITE-UNKNOWN-007] $name結果不明且清單查詢失敗', async ({ api, start }) => {
    vi.mocked(postersApi[api]).mockRejectedValue(new RequestTimeoutError())
    vi.mocked(postersApi.getPosters)
      .mockResolvedValueOnce(paged([shownPoster, takenDownPoster]))
      .mockRejectedValueOnce(new ApiError(500, { detail: '查詢出錯' }))
    const wrapper = await mountPage()

    await start(wrapper)

    expect(messages.warning).toHaveBeenCalledTimes(1)
    expect(messages.warning).toHaveBeenCalledWith(UNKNOWN_AND_LIST_FAILED_TEXT)
    expect(wrapper.text()).toContain('查詢出錯')
    expect(isDialogOpen(wrapper)).toBe(false)
    expect(postersApi[api]).toHaveBeenCalledTimes(1)
  })
})
