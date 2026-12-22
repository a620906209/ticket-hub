import { mount } from '@vue/test-utils'
import ElementPlus from 'element-plus'
import { describe, expect, it } from 'vitest'
import type { SalesStatus } from '../utils/salesWindow'
import SalesStatusTag from './SalesStatusTag.vue'

function mountTag(status: SalesStatus, isClosedDark?: boolean) {
  return mount(SalesStatusTag, { props: { status, isClosedDark }, global: { plugins: [ElementPlus] } }).find('.el-tag')
}

describe('SalesStatusTag', () => {
  // 後台列表靠外觀一眼分辨三種狀態；尚未開賣與已停售同為灰階，只能靠深淺區分
  it.each([
    ['NotOpen', '尚未開賣', 'el-tag--info', 'el-tag--light'],
    ['Open', '販售中', 'el-tag--success', 'el-tag--light'],
    ['Closed', '已停售', 'el-tag--info', 'el-tag--dark'],
  ] as const)('[AWU-EVENT-STATUS-001] render_When%sWithDarkClosed_ShowsExpectedAppearance', (status, label, typeClass, effectClass) => {
    const tag = mountTag(status, true)

    expect(tag.text()).toBe(label)
    expect(tag.classes()).toContain(typeClass)
    expect(tag.classes()).toContain(effectClass)
  })

  it('[AWU-EVENT-STATUS-003] render_WhenClosedWithoutProp_StaysLight', () => {
    const tag = mountTag('Closed')

    expect(tag.classes()).toContain('el-tag--info')
    expect(tag.classes()).toContain('el-tag--light')
  })
})
