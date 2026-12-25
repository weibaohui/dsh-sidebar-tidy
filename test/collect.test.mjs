/**
 * dsh-sidebar-tidy 结构发现回归（0.3 嵌套侧栏 / 底部槽位 / 浮层组件）。
 * 用最小 Fake DOM 直接驱动 client/index.js 的 collect()，不启动宿主。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)

class FakeEl {
  constructor(tag, attrs = {}, children = []) {
    this.tagName = String(tag).toUpperCase()
    this._attrs = {}
    for (const [k, v] of Object.entries(attrs)) this._attrs[k] = String(v)
    this.children = []
    this.parentElement = null
    this.dataset = {}
    this.style = {
      display: '',
      removeProperty(name) { delete this[name] },
    }
    for (const child of children) this.appendChild(child)
  }

  appendChild(child) {
    child.parentElement = this
    this.children.push(child)
    return child
  }

  getAttribute(key) {
    return Object.prototype.hasOwnProperty.call(this._attrs, key) ? this._attrs[key] : null
  }

  hasAttribute(key) {
    return Object.prototype.hasOwnProperty.call(this._attrs, key)
  }

  get lastElementChild() {
    return this.children.length ? this.children[this.children.length - 1] : null
  }

  contains(node) {
    let cur = node
    while (cur) {
      if (cur === this) return true
      cur = cur.parentElement
    }
    return false
  }

  querySelectorAll(selector) {
    const out = []
    const matcher = makeMatcher(selector)
    const walk = (el) => {
      for (const child of el.children) {
        if (matcher(child)) out.push(child)
        walk(child)
      }
    }
    walk(this)
    return out
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null
  }
}

function makeMatcher(selector) {
  const sel = String(selector).trim()
  if (sel === 'button') return (el) => el.tagName === 'BUTTON'
  const role = /^\[role=["']?([^\]"']+)["']?\]$/.exec(sel)
  if (role) return (el) => el.getAttribute('role') === role[1]
  return () => false
}

globalThis.HTMLElement = FakeEl
const Client = require('../client/index.js')
const { collect, findEntryRow, applyHiddenPlan } = Client.__internals

const el = (tag, attrs, children) => new FakeEl(tag, attrs, children)
const btn = (label) => el('button', { 'aria-label': label, title: label })

/** 0.3.0 web 侧栏真实形状：scrollRegion 包住 nav，footerActions 内是 slot/item。 */
function shape030() {
  const anchor = btn('新建会话')
  const nav = el('nav', { 'aria-label': '全局面板' }, [btn('插件'), btn('自动化任务'), btn('更多')])
  const scrollRegion = el('div', {}, [
    el('div', {}, [nav, el('div')]),
    el('span'),
  ])
  const cordisItem = el('div', { 'data-slot-item': '' })
  const gaokaoItem = el('div', { 'data-slot-item': '' }, [
    el('div', { class: 'gk-root' }, [
      el('div', { class: 'gk-card' }, [
        el('div', { class: 'gk-foot' }, [btn('随机抽一张'), btn('上一个'), btn('下一个')]),
      ]),
      el('div', { class: 'gk-stage' }, [el('div', { class: 'gk-board' })]),
    ]),
  ])
  const footerActions = el('div', {}, [
    el('div', { 'data-slot': 'sidebar.footer.action' }, [cordisItem, gaokaoItem]),
  ])
  const settingsArea = el('div', {}, [
    el('div', { 'data-slot': 'sidebar.settings' }, [btn('设置')]),
  ])
  const footArea = el('div', {}, [footerActions, settingsArea])
  const root = el('div', {}, [
    el('div', {}, [btn('新建会话'), btn('收起侧边栏')]),
    el('div', {}, [el('div', { 'data-slot': 'sidebar.session.action' }, [anchor])]),
    scrollRegion,
    footArea,
  ])
  return { root, anchor, nav, scrollRegion, footArea, footerActions, gaokaoItem, settingsArea }
}

test('0.3 形状：scrollRegion 与 footArea 不被误判为家族行/入口，gaokao 浮层不被收集', () => {
  const { root, anchor, nav } = shape030()
  const c = collect(root, anchor, null)
  assert.equal(c.list, nav)
  assert.deepEqual(c.family.map((e) => e.el), [], '面板列表外壳与底部区块不算家族行')
  assert.equal(c.panelRows.length, 3, '面板列表 3 个按钮')
  assert.deepEqual(c.footItems, [], '空槽位与 gaokao 浮层不产生底部入口')
})

test('0.3 形状：底部真实按钮入口被收集，浮动组件仍不收集', () => {
  const { root, anchor, footerActions } = shape030()
  const updateSlot = footerActions.children[0]
  const updateItem = el('div', { 'data-slot-item': '' }, [
    el('div', { class: 'wrapper' }, [el('div', {}, [btn('检查更新')])]),
  ])
  updateSlot.appendChild(updateItem)
  const c = collect(root, anchor, null)
  assert.equal(c.footItems.length, 1)
  assert.equal(c.footItems[0].el, updateItem, '隐藏的是单个入口项，不是整个槽位')
  assert.equal(c.footItems[0].clickEl.getAttribute('aria-label'), '检查更新')
})

test('0.3 形状：锚点后的直挂家族行仍被收集，遇到 scrollRegion 即停', () => {
  const { root, anchor, scrollRegion } = shape030()
  const familyEl = el('div', {}, [btn('知识库')])
  root.children.splice(2, 0, familyEl)
  const c = collect(root, anchor, null)
  assert.equal(c.family.length, 1)
  assert.equal(c.family[0].el, familyEl)
  assert.ok(!c.family.some((e) => e.el === scrollRegion || e.el === root.children[root.children.length - 1]))
})

test('0.2 形状保持兼容：直接面板列表 + 底部按钮 + 设置区不碰', () => {
  const anchor = btn('新建会话')
  const nav = el('nav', { 'aria-label': '全局面板' }, [btn('任务'), btn('收藏')])
  const gitEntry = btn('Git')
  const footArea = el('div', {}, [
    el('div', {}, [gitEntry]),
    el('div', {}, [el('div', {}, [btn('设置')])]),
  ])
  const root = el('div', {}, [
    el('div', {}, [btn('新建会话')]),
    el('div', {}, [anchor]),
    nav,
    footArea,
  ])
  const c = collect(root, anchor, null)
  assert.equal(c.panelRows.length, 2)
  assert.deepEqual(c.family, [])
  assert.equal(c.footItems.length, 1)
  assert.equal(c.footItems[0].clickEl, gitEntry)
  assert.ok(!c.footItems.some((e) => e.el === footArea.children[1]), '设置区永不收集')
})

test('findEntryRow：单子链透传到可点击行才算入口，多子浮层不误判', () => {
  const plain = btn('检查更新')
  assert.equal(findEntryRow(plain), plain)
  const wrapped = el('div', {}, [el('div', { 'data-slot-item': '' }, [plain])])
  assert.equal(findEntryRow(wrapped), plain)
  const multi = el('div', {}, [plain, el('span')])
  assert.equal(findEntryRow(multi), null, '有兄弟节点不是单一行')
  const floating = el('div', {}, [
    el('div', {}, [btn('随机'), btn('上一个'), btn('下一个')]),
  ])
  assert.equal(findEntryRow(floating), null, '浮层多按钮组件不当作入口')
})

test('底部递归：多子浮层（关闭按钮 + 内容面板）内部控件不被收集', () => {
  const { root, anchor, footerActions } = shape030()
  const slot = footerActions.children[0]
  const emptyItem = el('div', { 'data-slot-item': '' })
  const closeButton = btn('关闭黑板')
  const contentPanel = el('div', { class: 'panel' })
  const overlayItem = el('div', { 'data-slot-item': '' }, [
    el('div', { class: 'widget-root' }, [closeButton, contentPanel]),
  ])
  slot.appendChild(emptyItem)
  slot.appendChild(overlayItem)
  const c = collect(root, anchor, null)
  assert.deepEqual(c.footItems, [], '浮层内部关闭按钮不进入 footItems')

  const directOverlay = el('div', { class: 'widget-root' }, [btn('关闭'), el('div', { class: 'panel' })])
  slot.appendChild(directOverlay)
  const c2 = collect(root, anchor, null)
  assert.deepEqual(c2.footItems, [], '直接挂在槽位层的浮层同样不被下探')
})

test('隐藏回收：单项收起整个槽位 → 追加第二项恢复槽位 → 关闭收纳恢复全部', () => {
  const anchor = btn('新建会话')
  const itemA = el('div', { 'data-slot-item': '' }, [btn('更新 A')])
  const slot = el('div', { 'data-slot': 'sidebar.footer.action' }, [itemA])
  const footArea = el('div', {}, [
    el('div', {}, [slot]),
    el('div', {}, [el('div', {}, [btn('设置')])]),
  ])
  const root = el('div', {}, [
    el('div', {}, [btn('新建会话')]),
    el('div', {}, [anchor]),
    el('nav', {}, [btn('任务')]),
    footArea,
  ])
  const plan1 = collect(root, anchor, null).footItems.map((e) => ({ el: e.el, hide: true }))
  assert.equal(plan1.length, 1)
  assert.equal(plan1[0].el, slot, '单入口时收起的整个槽位')
  let hidden = applyHiddenPlan(plan1, null, false, new Set())
  assert.equal(slot.dataset.tidyHidden, '1')
  assert.equal(slot.style.display, 'none')

  const itemB = el('div', { 'data-slot-item': '' }, [btn('更新 B')])
  slot.appendChild(itemB)
  const plan2 = collect(root, anchor, null).footItems.map((e) => ({ el: e.el, hide: true }))
  assert.deepEqual(plan2.map((e) => e.el), [itemA, itemB])
  hidden = applyHiddenPlan(plan2, null, false, hidden)
  assert.equal(slot.dataset.tidyHidden, undefined, '槽位旧隐藏被恢复')
  assert.notEqual(slot.style.display, 'none')
  assert.equal(itemA.dataset.tidyHidden, '1')
  assert.equal(itemB.dataset.tidyHidden, '1')

  const planOff = plan2.map((e) => ({ ...e, hide: false }))
  hidden = applyHiddenPlan(planOff, null, false, hidden)
  assert.equal(hidden.size, 0)
  assert.equal(itemA.dataset.tidyHidden, undefined)
  assert.equal(itemB.dataset.tidyHidden, undefined)
  assert.notEqual(itemA.style.display, 'none')
  assert.notEqual(itemB.style.display, 'none')
})
