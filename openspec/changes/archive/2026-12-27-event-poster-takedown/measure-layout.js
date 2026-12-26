// event-poster-takedown 版面量測腳本（tasks.md 3.2）。在前端開發伺服器的同源分頁執行，
// import 本檔後呼叫 measureNav / measureColors / measurePosterDialog。
// 登入狀態以前端假狀態模擬：iframe 內改寫 Pinia auth store 並攔截 fetch，寫入請求一律不送到後端。
// 每筆結果 pass = false 時 failReasons 不為空；前置條件（寬度、路徑、命中數）不符也列為失敗。
const LONG_NAME = '會'.repeat(15) + 'ABCDEFGHIJKLMNO'
const ORGANIZER_ID = '00000000-0000-0000-0000-000000000001'
export const LONG_URL = 'https://localhost:15173/' + 'a'.repeat(500 - 'https://localhost:15173/'.length)

// 背景分頁不觸發 requestAnimationFrame，一律用 setTimeout 等待
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
async function waitFor(check, label) {
  for (let i = 0; i < 150; i++) {
    const value = check()
    if (value) return value
    await sleep(100)
  }
  throw new Error(`等待逾時：${label}`)
}

const posterRow = (index, overrides) => ({
  eventId: `00000000-0000-0000-0000-0000000001${String(index).padStart(2, '0')}`,
  title: `量測活動 ${index}`, startAtUtc: '2027-03-01T11:00:00Z', organizerName: '量測主辦方',
  posterUrl: '/favicon.svg', isTakenDown: false, takenDownAtUtc: null, takenDownByDisplayName: null, takedownReason: null, ...overrides,
})
const defaultPosters = [
  posterRow(1, { posterUrl: LONG_URL }),
  posterRow(2, { isTakenDown: true, takenDownAtUtc: '2026-12-27T01:00:00Z', takenDownByDisplayName: LONG_NAME, takedownReason: '原'.repeat(500) }),
]

export async function openFrame({ W, H = 900, path, displayName = '量測管理員', posters = defaultPosters }) {
  const frame = document.createElement('iframe')
  frame.style.cssText = `position:fixed;top:0;left:0;width:${W}px;height:${H}px;border:0;z-index:99999;background:#fff`
  frame.src = '/'
  document.body.appendChild(frame)
  await new Promise((resolve) => frame.addEventListener('load', resolve, { once: true }))
  const win = frame.contentWindow
  const doc = frame.contentDocument
  // 隱藏捲軸讓 media query 寬度與版面寬度都等於 W
  doc.documentElement.style.scrollbarWidth = 'none'
  const app = await waitFor(() => doc.querySelector('#app')?.__vue_app__, 'app')
  await waitFor(() => doc.querySelector('.buyer-header'), 'buyer-header')

  const realFetch = win.fetch.bind(win)
  const requests = []
  win.fetch = async (url, init = {}) => {
    const method = init.method ?? 'GET'
    const respond = (body, status = 200) => new win.Response(status === 204 ? null : JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
    if (method !== 'GET') {
      requests.push({ method, url, body: init.body ?? null })
      const match = /\/admin\/posters\/([^/]+)\/(take-down|restore)$/.exec(url)
      const row = match && posters.find((item) => item.eventId === match[1])
      if (!row) return respond({ status: 500, title: 'Blocked', detail: '量測期間不送出寫入請求' }, 500)
      const isTakeDown = match[2] === 'take-down'
      Object.assign(row, isTakeDown
        ? { isTakenDown: true, takenDownAtUtc: new Date().toISOString(), takenDownByDisplayName: displayName, takedownReason: JSON.parse(init.body).reason }
        : { isTakenDown: false, takenDownAtUtc: null, takenDownByDisplayName: null, takedownReason: null })
      return respond(null, 204)
    }
    if (url.startsWith('/api/admin/posters')) return respond({ items: posters, page: 1, pageSize: 20, totalCount: posters.length })
    if (url.startsWith('/api/admin') || url.startsWith('/api/organizers')) return respond([])
    return realFetch(url)
  }

  const token = `${btoa('{"alg":"none"}')}.${btoa(JSON.stringify({ OrganizerId: ORGANIZER_ID }))}.x`
  app.config.globalProperties.$pinia.state.value.auth.accessToken = token
  app.config.globalProperties.$pinia.state.value.auth.member = { id: ORGANIZER_ID, email: 'measure@example.test', displayName, role: 'Admin' }
  await app.config.globalProperties.$router.push(path)
  await sleep(1200)
  return { frame, win, doc, app, requests }
}

function helpers({ win, doc }) {
  const isVisible = (el) => {
    if (!el) return false
    const style = win.getComputedStyle(el)
    const rect = el.getBoundingClientRect()
    return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0
  }
  const box = (el) => {
    const { left, right, top, bottom } = el.getBoundingClientRect()
    return { left, right, top, bottom }
  }
  // 命中測試：四角內縮 3px 與中心都要點得到自己，被裁切或遮住就會失敗
  const isFullyHittable = (el) => {
    const { left, right, top, bottom } = box(el)
    return [[(left + right) / 2, (top + bottom) / 2], [left + 3, top + 3], [right - 3, top + 3], [left + 3, bottom - 3], [right - 3, bottom - 3]]
      .every(([x, y]) => { const hit = doc.elementFromPoint(x, y); return hit !== null && el.contains(hit) })
  }
  const countLines = (el) => {
    const range = doc.createRange()
    range.selectNodeContents(el)
    return new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size
  }
  return { isVisible, box, isFullyHittable, countLines }
}

const addStyle = (doc, css) => { if (css) { const style = doc.createElement('style'); style.textContent = css; doc.head.appendChild(style) } }
function checkEnvironment({ win, doc }, W, path, fail) {
  if (doc.documentElement.clientWidth !== W) fail(`clientWidth=${doc.documentElement.clientWidth}`)
  if (!win.matchMedia(`(width: ${W}px)`).matches) fail('media query 寬度不等於 W')
  if (win.location.pathname !== path) fail(`pathname=${win.location.pathname}`)
}

export async function measureNav({ W, path, longName = false, css = '' }) {
  const context = await openFrame({ W, path, displayName: longName ? LONG_NAME : undefined })
  const { frame, win, doc } = context
  const failReasons = []
  const fail = (reason) => failReasons.push(reason)
  try {
    const { isVisible, box, isFullyHittable, countLines } = helpers(context)
    addStyle(doc, css)
    await sleep(300)
    checkEnvironment(context, W, path, fail)
    const isPlatform = path.startsWith('/platform')
    const one = (selector) => {
      const matches = doc.querySelectorAll(selector)
      if (matches.length !== 1) throw new Error(`${selector} 命中數=${matches.length}`)
      if (!isVisible(matches[0])) fail(`${selector} 不可見`)
      return matches[0]
    }
    const nav = one(isPlatform ? '.platform-nav' : '.buyer-header')
    const switcher = one('.area-switcher')
    const navBox = box(nav)
    if (nav.scrollWidth > nav.clientWidth) fail(`導覽列溢出 ${nav.scrollWidth} > ${nav.clientWidth}`)
    const beyond = [...nav.querySelectorAll('*')].filter((el) => isVisible(el) && el.getBoundingClientRect().right > W + 0.01).map((el) => el.className)
    if (beyond.length) fail(`超出 W：${beyond.join(',')}`)
    const result = { W, path, longName }
    if (isPlatform) {
      const menu = one('.platform-nav-menu')
      const logout = one('.platform-nav-logout')
      const items = [...menu.querySelectorAll('.el-menu-item')]
      if (items.map((el) => el.textContent.trim()).join() !== '主辦方審核,海報管理') fail(`選單項目=${items.map((el) => el.textContent.trim())}`)
      for (const item of items) if (!isVisible(item) || !isFullyHittable(item)) fail(`選單項目「${item.textContent.trim()}」未完整可見`)
      const menuBox = box(menu)
      const logoutBox = box(logout)
      const switcherBox = box(switcher)
      const isStacked = menuBox.bottom <= logoutBox.top
      const isSameRow = Math.abs((menuBox.top + menuBox.bottom) / 2 - (logoutBox.top + logoutBox.bottom) / 2) <= 2
      if (W <= 720 ? !isStacked : !isSameRow) fail(`列位置不符 stacked=${isStacked} sameRow=${isSameRow}`)
      const gap = navBox.right - parseFloat(win.getComputedStyle(nav).paddingRight) - switcherBox.right
      if (Math.abs(gap) > 1) fail(`切換選單右緣差=${gap}`)
      Object.assign(result, { isStacked, isSameRow, switcherRightGap: gap })
    } else {
      const trigger = one('.member-trigger')
      if (longName && trigger.textContent.trim() !== LONG_NAME) fail('會員名稱不是 30 字元')
      const lines = { member: countLines(trigger), brand: countLines(one('.brand')), activity: countLines(one('.buyer-nav .nav-link')), orders: countLines(one('.buyer-actions > .nav-link')) }
      for (const [name, count] of Object.entries(lines)) if ((name === 'member' || W >= 361) && count !== 1) fail(`${name} 行數=${count}`)
      if (trigger.scrollHeight > trigger.clientHeight) fail(`會員名稱上下裁切 ${trigger.scrollHeight} > ${trigger.clientHeight}`)
      const maxBottom = Math.max(...[...nav.querySelectorAll('*')].filter((el) => el.getClientRects().length).map((el) => el.getBoundingClientRect().bottom))
      if (maxBottom > navBox.bottom) fail(`元素底緣 ${maxBottom} > 頂列底緣 ${navBox.bottom}`)
      const button = one('.area-switcher-trigger')
      const visibleText = button.innerText.trim()
      if (visibleText !== (W <= 480 ? '前台' : '會員前台')) fail(`切換鈕文字=${visibleText}`)
      if (button.getAttribute('aria-label') !== '會員前台' || button.title !== '會員前台') fail('切換鈕 aria-label／title 不符')
      Object.assign(result, { lines, visibleText, maxBottom, headerBottom: navBox.bottom })
    }
    return { ...result, pass: failReasons.length === 0, failReasons }
  } catch (error) {
    return { W, path, longName, pass: false, failReasons: [...failReasons, String(error)] }
  } finally {
    frame.remove()
  }
}

export async function measureColors({ css = '' } = {}) {
  const areas = [
    { path: '/', layout: '.buyer-layout', variable: '--color-bg' },
    { path: '/admin/venues', layout: '.admin-layout', nav: '.admin-nav', variable: '--color-bg-organizer', accent: '--color-area-organizer' },
    { path: '/platform/organizers', layout: '.platform-layout', nav: '.platform-nav', variable: '--color-bg-platform', accent: '--color-area-platform' },
  ]
  const failReasons = []
  const rows = []
  for (const area of areas) {
    const context = await openFrame({ W: 1280, path: area.path })
    const { frame, win, doc } = context
    try {
      addStyle(doc, css)
      checkEnvironment(context, 1280, area.path, (reason) => failReasons.push(`${area.path} ${reason}`))
      const resolve = (variable) => {
        const probe = doc.createElement('div')
        probe.style.backgroundColor = win.getComputedStyle(doc.documentElement).getPropertyValue(variable).trim()
        doc.body.appendChild(probe)
        const color = win.getComputedStyle(probe).backgroundColor
        probe.remove()
        return color
      }
      const row = { path: area.path, background: win.getComputedStyle(doc.querySelector(area.layout)).backgroundColor, expected: resolve(area.variable) }
      if (!/^rgb\(/.test(row.background) || row.background !== row.expected) failReasons.push(`${area.path} 背景 ${row.background} ≠ ${row.expected}`)
      if (area.nav) {
        const style = win.getComputedStyle(doc.querySelector(area.nav))
        Object.assign(row, { border: `${style.borderTopWidth} ${style.borderTopColor}`, expectedBorder: `4px ${resolve(area.accent)}`, navBackground: style.backgroundColor })
        if (row.border !== row.expectedBorder) failReasons.push(`${area.path} 色條 ${row.border} ≠ ${row.expectedBorder}`)
        if (row.navBackground !== 'rgb(255, 255, 255)') failReasons.push(`${area.path} 導覽列背景 ${row.navBackground}`)
        row.triggerText = doc.querySelector('.area-switcher-trigger').innerText.trim()
        if (row.triggerText !== (area.path.startsWith('/admin') ? '主辦方後台' : '平台管理')) failReasons.push(`${area.path} 切換鈕文字 ${row.triggerText}`)
        if (doc.querySelectorAll('.area-switcher-label-short').length !== 0) failReasons.push(`${area.path} 有縮寫文字元素`)
      }
      rows.push(row)
    } catch (error) {
      failReasons.push(`${area.path} ${error}`)
    } finally {
      frame.remove()
    }
  }
  if (new Set(rows.map((row) => row.background)).size !== 3) failReasons.push('三區背景未兩兩不同')
  return { rows, pass: failReasons.length === 0, failReasons }
}

export async function measurePosterDialog({ W = 320, H = 640, css = '' } = {}) {
  const path = '/platform/posters'
  const context = await openFrame({ W, H, path })
  const { frame, doc } = context
  const failReasons = []
  const fail = (reason) => failReasons.push(reason)
  try {
    const { box, isFullyHittable } = helpers(context)
    addStyle(doc, css)
    await sleep(300)
    checkEnvironment(context, W, path, fail)
    const longRows = [...doc.querySelectorAll('.poster-url')].filter((el) => el.textContent === LONG_URL && LONG_URL.length === 500)
    if (longRows.length !== 1) throw new Error(`500 字元網址列數=${longRows.length}`)
    const checkPage = (label) => {
      const { scrollWidth, clientWidth } = doc.documentElement
      if (scrollWidth > clientWidth) fail(`${label} 頁面水平捲軸 ${scrollWidth} > ${clientWidth}`)
      return { scrollWidth, clientWidth }
    }
    const pageBefore = checkPage('開啟前')
    ;[...longRows[0].closest('tr').querySelectorAll('button')].find((el) => el.textContent.trim() === '下架海報').click()
    const dialog = await waitFor(() => doc.querySelector('.el-dialog'), '對話框')
    await sleep(800)
    const pageAfter = checkPage('開啟後')
    const dialogBox = box(dialog)
    if (dialogBox.left < 0 || dialogBox.right > W || dialogBox.top < 0 || dialogBox.bottom > H) fail(`對話框超出視窗 ${JSON.stringify(dialogBox)}`)
    const buttons = [...dialog.querySelectorAll('.el-dialog__footer button')]
    if (buttons.map((el) => el.textContent.trim()).join() !== '取消,確認下架') fail(`按鈕=${buttons.map((el) => el.textContent.trim())}`)
    const controls = [dialog.querySelector('textarea'), ...buttons]
    const controlBoxes = controls.map((el) => {
      if (!isFullyHittable(el)) fail(`${el.textContent.trim() || el.tagName} 未完整可見或點不到`)
      return { name: el.textContent.trim() || el.tagName, ...box(el) }
    })
    return { W, H, pageBefore, pageAfter, dialogBox, controlBoxes, pass: failReasons.length === 0, failReasons }
  } catch (error) {
    return { W, H, pass: false, failReasons: [...failReasons, String(error)] }
  } finally {
    frame.remove()
  }
}
