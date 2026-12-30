import { expect, test, type Browser, type Page } from '@playwright/test'
import { createAccount, setQueueMode } from './support/apiClient.ts'
import { FailureList } from './support/failureList.ts'
import { abortFirstRequest } from './support/pageObservers.ts'
import {
  REMOVED_SEAT,
  UNKNOWN_ORDER,
  UNKNOWN_ORDER_WITH_REMOVAL,
  LOAD_FAILURE,
  buySeatAsAnotherBuyer,
  closeTopMessage,
  enterConfirmStep,
  expectOnlyLoadFailure,
  expectSettledMessages,
  expectShownMessages,
  joinAndReturnToSeatSelection,
  joinQueueByApi,
  joinRequest,
  leaveToMyOrders,
  moveMessageToTopDuringFirstReload,
  moveMessageToTopDuringRetry,
  openConfirmStep,
  orderRequest,
  placeNextOrderWithUnknownResult,
  queueStatusRequest,
  readQueueStatus,
  readServerTime,
  selectSeat,
  submitJoinByKeyboard,
  waitForPageToSettle,
  waitUntilAdmitted,
  type ReloadScenario,
} from './support/reloadScenario.ts'
import { holdResponse, type HeldRequest, type HeldResponse } from './support/requestControl.ts'
import { assertServerClockInSync } from './support/serverClock.ts'
import { readSiteUrls } from './support/siteUrls.ts'

// 30 秒以上的讀取與寫入扣住需要較長的代理逾時，重新載入期間的案例一律走 web-direct（design.md 決策 3）
const { webDirectUrl } = readSiteUrls()

test.beforeEach(assertServerClockInSync)

type Variant = (browser: Browser) => Promise<void>

/** 每個變體有自己的活動與買家，可平行執行；逐項列出失敗。 */
async function runVariants(browser: Browser, variants: Record<string, Variant>): Promise<void> {
  const failures = new FailureList()
  await Promise.all(Object.entries(variants).map(([label, run]) => failures.check(label, () => run(browser))))
  failures.expectNone()
}

type Move = (scenario: ReloadScenario) => Promise<HeldRequest>

/** 訊息已移到頂端、重新查詢的座位請求仍扣住時，交給變體接手。 */
function duringReload(move: Move, act: (scenario: ReloadScenario, seats: HeldRequest) => Promise<void>): Variant {
  return async (browser) => {
    const scenario = await openConfirmStep(browser, webDirectUrl)
    await act(scenario, await move(scenario))
  }
}

const first = moveMessageToTopDuringFirstReload
const retry = moveMessageToTopDuringRetry

async function expectNoToastAfterLeaving(page: Page, seats: HeldRequest): Promise<void> {
  await leaveToMyOrders(page)
  await seats.release()
  await waitForPageToSettle(page)
  await expect(page.locator('.el-message'), '提示訊息').toHaveCount(0)
}

test('RBT-RELOAD-001 重新查詢期間重新加入排隊（BW-ORDER-UNKNOWN-025）', async ({ browser }) => {
  await runVariants(browser, {
    '025-a': duringReload(first, async (scenario, seats) => {
      const { page, event } = scenario
      await buySeatAsAnotherBuyer(scenario)
      await joinAndReturnToSeatSelection(page, event)
      await expectShownMessages(page)
      await seats.release()
      await expectSettledMessages(page, { checkout: REMOVED_SEAT })
    }),
    '025-b': duringReload(first, async ({ page, event }, seats) => {
      await joinAndReturnToSeatSelection(page, event)
      await expectShownMessages(page)
      await seats.abort()
      await expectOnlyLoadFailure(page)
    }),
    '025-c': duringReload(first, async ({ page, event }, seats) => {
      await joinAndReturnToSeatSelection(page, event)
      await expectShownMessages(page)
      await expectNoToastAfterLeaving(page, seats)
    }),
  })
})

test('RBT-RELOAD-002 重新查詢期間關閉訊息（BW-ORDER-UNKNOWN-026）', async ({ browser }) => {
  await runVariants(browser, {
    '026-a': duringReload(retry, async (scenario, seats) => {
      const { page, event } = scenario
      await closeTopMessage(page)
      await buySeatAsAnotherBuyer(scenario)
      await seats.release()
      await expectSettledMessages(page, { top: UNKNOWN_ORDER_WITH_REMOVAL })
      await joinAndReturnToSeatSelection(page, event)
      await selectSeat(page, '2')
      await placeNextOrderWithUnknownResult(page)
      await expectSettledMessages(page, { checkout: UNKNOWN_ORDER })
    }),
    '026-b': duringReload(retry, async ({ page }, seats) => {
      await closeTopMessage(page)
      await seats.abort()
      await expectOnlyLoadFailure(page)
    }),
    '026-c': duringReload(first, async ({ page }, seats) => {
      await closeTopMessage(page)
      await expectNoToastAfterLeaving(page, seats)
    }),
    '026-d': duringReload(retry, async ({ page, event }, seats) => {
      await closeTopMessage(page)
      await seats.release()
      await expectSettledMessages(page)
      await joinAndReturnToSeatSelection(page, event)
      await placeNextOrderWithUnknownResult(page)
      await expectSettledMessages(page, { checkout: UNKNOWN_ORDER })
    }),
  })
})

async function joinAndExpectSalesClosed({ page, event, salesEndAt }: ReloadScenario): Promise<void> {
  const serverTime = await readServerTime()
  const browserTime = await page.evaluate(() => Date.now())
  if (serverTime <= salesEndAt! || browserTime >= salesEndAt!) {
    throw new Error(`時序問題：伺服器須已停售而瀏覽器尚未（距停售 伺服器 ${serverTime - salesEndAt!}ms、瀏覽器 ${browserTime - salesEndAt!}ms）`)
  }
  const { pathname } = joinRequest(event)
  const response = page.waitForResponse((candidate) => candidate.request().method() === 'POST' && pathname.test(new URL(candidate.url()).pathname))
  await submitJoinByKeyboard(page)
  expect((await response).status(), '加入排隊的回應').toBe(409)
  expect((await (await response).json()).title).toBe('SalesClosed')
  await expect(page.getByText('本活動已停售').first()).toBeVisible()
}

function duringReloadWithSalesEnding(act: (scenario: ReloadScenario) => Promise<void>, seatsOutcome: 'release' | 'abort'): Variant {
  return async (browser) => {
    const scenario = await openConfirmStep(browser, webDirectUrl, { isSalesEndingSoon: true })
    // 停售後就買不到了：趁買家還停在確認步驟時先買走
    if (seatsOutcome === 'release') await buySeatAsAnotherBuyer(scenario)
    const seats = await first(scenario)
    await joinAndExpectSalesClosed(scenario)
    await seats[seatsOutcome]()
    await act(scenario)
  }
}

test('RBT-RELOAD-003 訊息移回結帳列（BW-ORDER-UNKNOWN-027）', async ({ browser }) => {
  await runVariants(browser, {
    '027-a': duringReloadWithSalesEnding(async ({ page }) => {
      await expectSettledMessages(page, { checkout: UNKNOWN_ORDER_WITH_REMOVAL })
    }, 'release'),
    '027-b': duringReloadWithSalesEnding(async ({ page }) => {
      await expectSettledMessages(page, { top: LOAD_FAILURE, checkout: UNKNOWN_ORDER })
      await expect(page.getByRole('button', { name: '重試' })).toBeVisible()
    }, 'abort'),
    '027-c': duringReload(retry, async ({ page, event, buyer }, seats) => {
      // 等同同一買家在另一個分頁加入排隊並入場
      await joinQueueByApi(buyer, event)
      await waitUntilAdmitted(buyer, event)
      await seats.release()
      await expectSettledMessages(page, { checkout: UNKNOWN_ORDER })
    }),
  })
})

/** 送出加入排隊，後端已受理但回應扣住。 */
async function holdJoinResponse({ page, event }: ReloadScenario): Promise<HeldResponse> {
  const join = await holdResponse(page, joinRequest(event))
  await submitJoinByKeyboard(page)
  expect((await join.waitForBackend()).status, '後端受理加入排隊').toBe(201)
  return join
}

/** 回應還沒到，重新查詢先完成並查得已入場：訊息移回結帳列。 */
async function completeReloadWhileJoinHeld(scenario: ReloadScenario, seats: HeldRequest): Promise<HeldResponse> {
  const join = await holdJoinResponse(scenario)
  await waitUntilAdmitted(scenario.buyer, scenario.event)
  await seats.release()
  await expectSettledMessages(scenario.page, { checkout: UNKNOWN_ORDER })
  return join
}

function waitForQueueStatus({ page, event }: ReloadScenario) {
  const { method, pathname } = queueStatusRequest(event)
  return page.waitForResponse((candidate) => candidate.request().method() === method && pathname.test(new URL(candidate.url()).pathname))
}

test('RBT-RELOAD-004 加入排隊沒收到回應（BW-ORDER-UNKNOWN-028）', async ({ browser }) => {
  await runVariants(browser, {
    '028-a': async (browser) => {
      // 註冊放在扣住之前，縮短扣住的時間
      const others = [await createAccount(), await createAccount()]
      await duringReload(first, async (scenario, seats) => {
        const { page, event, buyer } = scenario
        await Promise.all(others.map(async (other) => {
          await joinQueueByApi(other, event)
          await waitUntilAdmitted(other, event)
        }))
        const join = await holdJoinResponse(scenario)
        expect(await readQueueStatus(buyer, event), '名額已滿，買家在佇列中').toMatchObject({ status: 'Waiting' })
        await join.drop()
        await expect(page.getByRole('heading', { name: '排隊中，請稍候' })).toBeVisible()
        await expectShownMessages(page)
        await seats.release()
        await expectSettledMessages(page)
      })(browser)
    },
    '028-b': duringReload(retry, async (scenario, seats) => {
      const { page, organizer, event } = scenario
      const join = await holdJoinResponse(scenario)
      await setQueueMode(organizer, event.id, false)
      await join.drop()
      await expect(page.getByRole('button', { name: '下一步' })).toBeVisible()
      await expectShownMessages(page)
      await buySeatAsAnotherBuyer(scenario, { isQueueModeEnabled: false })
      await seats.release()
      await expectSettledMessages(page, { checkout: REMOVED_SEAT })
    }),
    '028-c': duringReload(first, async (scenario, seats) => {
      const join = await completeReloadWhileJoinHeld(scenario, seats)
      await join.drop()
      await expectSettledMessages(scenario.page)
    }),
    '028-d': duringReload(first, async (scenario, seats) => {
      const { page } = scenario
      const join = await completeReloadWhileJoinHeld(scenario, seats)
      await enterConfirmStep(page)
      await abortFirstRequest(page, orderRequest)
      const reloadStatus = waitForQueueStatus(scenario)
      await page.getByRole('button', { name: '確認訂單' }).click()
      if ((await (await reloadStatus).json()).status !== 'Admitted') throw new Error('時序問題：下一筆訂單的重新查詢時已非入場狀態')
      await expectSettledMessages(page, { checkout: UNKNOWN_ORDER })
      const confirmStatus = waitForQueueStatus(scenario)
      await join.drop()
      await confirmStatus
      await expectSettledMessages(page, { checkout: UNKNOWN_ORDER })
    }),
  })
})
