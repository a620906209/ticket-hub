import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { describe, expect, it } from 'vitest'
import SeatSalesProgress from './SeatSalesProgress.vue'

function mountProgress(availableSeatCount: number, heldSeatCount: number, soldSeatCount: number) {
  return mount(SeatSalesProgress, {
    props: { eventName: '跨年演唱會', availableSeatCount, heldSeatCount, soldSeatCount },
    global: { plugins: [ElementPlus] },
  })
}

describe('SeatSalesProgress', () => {
  it('[AWU-EVENT-PROGRESS-001] render_WithHeldSeats_ShowsSoldTotalHeldAndAccessibleValue', () => {
    const wrapper = mountProgress(370, 10, 120)

    expect(wrapper.text()).toContain('座位 已售 120 / 500（24%）')
    expect(wrapper.text()).toContain('保留中 10')
    const bar = wrapper.find('[role="progressbar"]')
    expect(bar.attributes('aria-valuenow')).toBe('24')
    // 同頁有多條進度條，名稱要能分辨是哪一場活動
    expect(bar.attributes('aria-label')).toContain('跨年演唱會')
  })

  // 級距以未捨去的比例判定：49.9% 與 89.9% 不可因四捨五入跳到下一級
  it.each([
    [499, 'var(--el-color-info)'],
    [500, 'var(--el-color-primary)'],
    [899, 'var(--el-color-primary)'],
    [900, 'var(--el-color-success)'],
  ])('[AWU-EVENT-PROGRESS-002] render_WhenSold%sOfThousand_UsesTierColor', (sold, color) => {
    const wrapper = mountProgress(1000 - sold, 0, sold)

    expect(wrapper.find('.el-progress-bar__inner').attributes('style')).toContain(`background-color: ${color}`)
  })

  it('[AWU-EVENT-PROGRESS-003] render_WhenNoSeats_ShowsEmptyWordingWithoutBar', () => {
    const wrapper = mountProgress(0, 0, 0)

    expect(wrapper.text()).toBe('尚無座位資料')
    expect(wrapper.find('[role="progressbar"]').exists()).toBe(false)
  })

  // 無條件捨去：尚有 1 席未售時不可顯示 100%
  it('[AWU-EVENT-PROGRESS-004] render_WhenOneSeatLeft_FloorsPercentAndOmitsHeld', () => {
    const wrapper = mountProgress(1, 0, 999)

    expect(wrapper.text()).toContain('座位 已售 999 / 1000（99%）')
    expect(wrapper.text()).not.toContain('保留中')
    expect(wrapper.find('[role="progressbar"]').attributes('aria-valuenow')).toBe('99')
  })
})
