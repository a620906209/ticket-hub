import type { Page } from '@playwright/test'
import { expect, LONG_DISPLAY_NAME, test } from './fixtures.ts'
import { expectViewportWidth, installLayoutMeasurement } from './layoutMeasurement.ts'

const VIEWPORT_HEIGHT = 900

const platformPages = [
  { path: '/platform/organizers', readyText: '量測主辦方' },
  { path: '/platform/posters', readyText: '下架海報' },
  { path: '/platform/seat-maps', readyText: '未使用，可編輯' },
]

async function openPage(page: Page, width: number, path: string, readyText: string): Promise<void> {
  await page.setViewportSize({ width, height: VIEWPORT_HEIGHT })
  await page.goto(path)
  await expect(page.getByText(readyText).last()).toBeVisible()
  await expect(page).toHaveURL(path)
  await expectViewportWidth(page, width)
}

async function expectSwitcherFullyVisible(page: Page, navSelector: string): Promise<void> {
  // toBeVisible 不看透明度，外層可見也不代表按鈕本身看得到
  const isTriggerVisible = await page.locator(navSelector).evaluate((nav) => {
    const trigger = nav.querySelector('.area-switcher-trigger')!
    return trigger.checkVisibility({ opacityProperty: true }) && window.layoutMeasurement.isFullyVisibleWithin(trigger, nav)
  })
  expect(isTriggerVisible, '區域切換鈕完整可見').toBe(true)
}

test.beforeEach(async ({ page }) => {
  await installLayoutMeasurement(page)
})

test.describe('AWU-AREA-NAV-OVERFLOW-001 平台管理導覽列', () => {
  for (const width of [320, 390, 720, 721, 800, 1280]) {
    for (const { path, readyText } of platformPages) {
      test(`${path} 寬 ${width}`, async ({ page, signInAsAdmin }) => {
        await signInAsAdmin()
        await openPage(page, width, path, readyText)

        await expect(page.locator('.area-switcher')).toHaveCount(1)
        await expectSwitcherFullyVisible(page, '.platform-nav')
        await expect(page.locator('.platform-nav-menu .el-menu-item')).toHaveText(['主辦方審核', '海報管理', '座位圖管理'])

        const layout = await page.locator('.platform-nav').evaluate((nav) => {
          const { findNavOverflows, isFullyVisibleWithin } = window.layoutMeasurement
          const getRect = (selector: string) => nav.querySelector(selector)!.getBoundingClientRect()
          const menu = getRect('.platform-nav-menu')
          const logout = getRect('.platform-nav-logout')
          const switcher = getRect('.area-switcher')
          const contentRight = nav.getBoundingClientRect().right - parseFloat(getComputedStyle(nav).paddingRight)
          return {
            overflows: findNavOverflows(nav),
            hiddenItems: [...nav.querySelectorAll('.platform-nav-menu .el-menu-item')]
              .filter((item) => !isFullyVisibleWithin(item, nav))
              .map((item) => item.textContent),
            isMenuAboveLogout: menu.bottom <= logout.top,
            isMenuBesideLogout: menu.right <= logout.left && menu.top < logout.bottom && logout.top < menu.bottom,
            isLogoutBesideSwitcher: logout.right <= switcher.left && logout.top < switcher.bottom && switcher.top < logout.bottom,
            switcherRightGap: Math.abs(contentRight - switcher.right),
          }
        })

        expect(layout.overflows).toEqual([])
        expect(layout.hiddenItems, '未完整可見的選單項目').toEqual([])
        expect({ above: layout.isMenuAboveLogout, beside: layout.isMenuBesideLogout }, '選單與登出按鈕的列關係').toEqual({
          above: width <= 720,
          beside: width > 720,
        })
        expect(layout.isLogoutBesideSwitcher, '登出按鈕與切換選單在同一列').toBe(true)
        expect(layout.switcherRightGap, '切換選單與內容區右緣的差').toBeLessThanOrEqual(1)
      })
    }
  }
})

test.describe('AWU-AREA-NAV-OVERFLOW-001 會員前台頂列', () => {
  for (const displayName of ['量測管理員', LONG_DISPLAY_NAME]) {
    for (const width of [320, 361, 390, 480, 481, 1280]) {
      test(`會員名稱 ${displayName.length} 字元，寬 ${width}`, async ({ page, signInAsAdmin }) => {
        await signInAsAdmin({ displayName })
        await openPage(page, width, '/', '量測活動')

        await expect(page.locator('.area-switcher')).toHaveCount(1)
        await expectSwitcherFullyVisible(page, '.buyer-header')
        await expect(page.locator('.member-trigger')).toHaveText(displayName)

        const layout = await page.locator('.buyer-header').evaluate((header) => {
          const { countLines, findNavOverflows, isVisible } = window.layoutMeasurement
          const query = (selector: string) => header.querySelector(selector)!
          const trigger = query('.member-trigger')
          const headerBottom = header.getBoundingClientRect().bottom
          return {
            overflows: findNavOverflows(header, '.member-trigger'),
            belowHeader: [...header.querySelectorAll('*')]
              .filter((element) => isVisible(element) && element.getBoundingClientRect().bottom > headerBottom)
              .map((element) => element.className),
            memberNameClippedBy: Math.max(0, trigger.scrollHeight - trigger.clientHeight),
            memberNameLines: countLines(trigger),
            otherLines: {
              brand: countLines(query('.brand')),
              events: countLines(query('.buyer-nav .nav-link')),
              orders: countLines(query('.buyer-actions > .nav-link')),
            },
          }
        })

        expect(layout.overflows).toEqual([])
        expect(layout.belowHeader, '超出頂列底緣的元素').toEqual([])
        expect(layout.memberNameClippedBy, '會員名稱被上下裁切的高度').toBe(0)
        expect(layout.memberNameLines, '會員名稱行數').toBe(1)
        // 360 以下這三者可換行
        if (width >= 361) expect(layout.otherLines).toEqual({ brand: 1, events: 1, orders: 1 })
      })
    }
  }
})

test('AWU-AREA-LAYOUT-001 三個區域的背景色與色條實際套用', async ({ page, signInAsAdmin }) => {
  await signInAsAdmin()

  async function readColors(path: string, readyText: string, selectors: { root: string; nav: string }) {
    await openPage(page, 1280, path, readyText)
    return page.evaluate(({ root, nav }) => {
      const probe = document.body.appendChild(document.createElement('span'))
      const resolveToken = (name: string) => {
        if (!getComputedStyle(probe).getPropertyValue(name)) throw new Error(`沒有定義 ${name}`)
        probe.style.color = `var(${name})`
        return getComputedStyle(probe).color
      }
      const navStyle = getComputedStyle(document.querySelector(nav)!)
      return {
        background: getComputedStyle(document.querySelector(root)!).backgroundColor,
        navBackground: navStyle.backgroundColor,
        navBar: `${navStyle.borderTopWidth} ${navStyle.borderTopStyle} ${navStyle.borderTopColor}`,
        tokens: {
          buyer: resolveToken('--color-bg'),
          organizer: resolveToken('--color-bg-organizer'),
          platform: resolveToken('--color-bg-platform'),
          organizerBar: resolveToken('--color-area-organizer'),
          platformBar: resolveToken('--color-area-platform'),
        },
      }
    }, selectors)
  }

  const buyer = await readColors('/', '量測活動', { root: '.buyer-layout', nav: '.buyer-header' })
  const organizer = await readColors('/admin/venues', '新增座位圖', { root: '.admin-layout', nav: '.admin-nav' })
  const platform = await readColors('/platform/organizers', '量測主辦方', { root: '.platform-layout', nav: '.platform-nav' })

  expect(buyer.background).toBe(buyer.tokens.buyer)
  expect(organizer.background).toBe(organizer.tokens.organizer)
  expect(platform.background).toBe(platform.tokens.platform)
  expect(new Set([buyer.background, organizer.background, platform.background]).size, '背景色種類').toBe(3)

  for (const { area, bar } of [
    { area: organizer, bar: organizer.tokens.organizerBar },
    { area: platform, bar: platform.tokens.platformBar },
  ]) {
    expect(area.navBar).toBe(`4px solid ${bar}`)
    expect(area.navBackground).toBe('rgb(255, 255, 255)')
  }
})

test.describe('AWU-AREA-SWITCH-006 區域切換鈕文字', () => {
  for (const { width, text } of [
    { width: 320, text: '前台' },
    { width: 390, text: '前台' },
    { width: 480, text: '前台' },
    { width: 481, text: '會員前台' },
    { width: 1280, text: '會員前台' },
  ]) {
    test(`會員前台寬 ${width} 顯示「${text}」`, async ({ page, signInAsAdmin }) => {
      await signInAsAdmin()
      await openPage(page, width, '/', '量測活動')

      const trigger = page.locator('.area-switcher-trigger')
      await expect(trigger).toHaveText(text, { useInnerText: true })
      await expect(trigger).toHaveAttribute('aria-label', '會員前台')
      await expect(trigger).toHaveAttribute('title', '會員前台')
    })
  }

  for (const { path, readyText, text } of [
    { path: '/admin/venues', readyText: '新增座位圖', text: '主辦方後台' },
    { path: '/platform/organizers', readyText: '量測主辦方', text: '平台管理' },
  ]) {
    test(`${text}在窄螢幕不縮寫`, async ({ page, signInAsAdmin }) => {
      await signInAsAdmin()
      await openPage(page, 320, path, readyText)

      await expect(page.locator('.area-switcher-trigger')).toHaveText(text, { useInnerText: true })
      await expect(page.locator('.area-switcher-label-short')).toHaveCount(0)
    })
  }
})
