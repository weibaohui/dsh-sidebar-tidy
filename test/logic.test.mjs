/**
 * dsh-sidebar-tidy 离线测试：偏好归一化、白名单解析、收纳判定。
 * logic.js 纯函数直测，不启动宿主、不碰 DOM。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const L = require('../client/logic.js')

const { DEFAULT_PREFS, normalizePrefs, parseKeepTokens, shouldKeep, decide, planHide, pickLabel } = L

// ── 偏好归一化 ────────────────────────────────────────────────────────

test('默认配置即合法配置，junk 输入全兜底', () => {
  assert.deepEqual(normalizePrefs(null), DEFAULT_PREFS)
  assert.deepEqual(normalizePrefs(undefined), DEFAULT_PREFS)
  assert.deepEqual(normalizePrefs('junk'), DEFAULT_PREFS)
  assert.deepEqual(normalizePrefs(42), DEFAULT_PREFS)
  assert.deepEqual(normalizePrefs({}), DEFAULT_PREFS)
})

test('布尔字段宽松解析：字符串/数字都认，坏值回默认', () => {
  assert.equal(normalizePrefs({ enabled: 'true' }).enabled, true)
  assert.equal(normalizePrefs({ enabled: 1 }).enabled, true)
  assert.equal(normalizePrefs({ enabled: 'false' }).enabled, false)
  assert.equal(normalizePrefs({ enabled: 'yes' }).enabled, DEFAULT_PREFS.enabled)
  assert.equal(normalizePrefs({ collapsePanels: 0 }).collapsePanels, false)
  assert.equal(normalizePrefs({ collapseFamily: null }).collapseFamily, true)
})

test('buttonLabel 允许空（自动命名）、截断 12 字；keepVisible 截断 400 字', () => {
  assert.equal(normalizePrefs({}).buttonLabel, '', '默认空 = 跟随语言自动命名')
  assert.equal(normalizePrefs({ buttonLabel: '工具箱' }).buttonLabel, '工具箱')
  assert.equal(normalizePrefs({ buttonLabel: '   ' }).buttonLabel, '')
  assert.equal(normalizePrefs({ buttonLabel: 123 }).buttonLabel, '')
  assert.equal(normalizePrefs({ buttonLabel: 'x'.repeat(99) }).buttonLabel.length, 12)
  assert.equal(normalizePrefs({ keepVisible: 'a'.repeat(999) }).keepVisible.length, 400)
})

// ── 白名单 ────────────────────────────────────────────────────────────

test('白名单分隔符：逗号/中文逗号/顿号/分号/换行，大小写不敏感', () => {
  assert.deepEqual(parseKeepTokens('任务, 收藏、Git；IM\nqa'), ['任务', '收藏', 'git', 'im', 'qa'])
  assert.deepEqual(parseKeepTokens(''), [])
  assert.deepEqual(parseKeepTokens(null), [])
  assert.deepEqual(parseKeepTokens('  '), [])
})

test('shouldKeep：token 是名称子串即命中', () => {
  assert.equal(shouldKeep('任务看板', ['任务']), true)
  assert.equal(shouldKeep('Global Tasks', ['task']), true)
  assert.equal(shouldKeep('知识库', ['任务', '收藏']), false)
  assert.equal(shouldKeep('', ['任务']), false)
})

// ── 收纳判定 ──────────────────────────────────────────────────────────

test('默认偏好：三类全收', () => {
  const prefs = normalizePrefs({})
  assert.equal(decide({ kind: 'panel', label: '数据面板' }, prefs, []), true)
  assert.equal(decide({ kind: 'family', label: '工艺库' }, prefs, []), true)
  assert.equal(decide({ kind: 'footer', label: '高考' }, prefs, []), true)
})

test('总开关关闭 → 一律不收', () => {
  const prefs = normalizePrefs({ enabled: false })
  assert.equal(decide({ kind: 'panel', label: '数据面板' }, prefs, []), false)
  assert.equal(decide({ kind: 'family', label: '工艺库' }, prefs, []), false)
})

test('范围开关独立：只关家族行', () => {
  const prefs = normalizePrefs({ collapseFamily: false })
  assert.equal(decide({ kind: 'panel', label: '数据面板' }, prefs, []), true)
  assert.equal(decide({ kind: 'family', label: '工艺库' }, prefs, []), false)
  assert.equal(decide({ kind: 'footer', label: '高考' }, prefs, []), true)
})

test('白名单命中 → 不收；白名单在全开关关闭时也不误收', () => {
  const prefs = normalizePrefs({ keepVisible: '任务' })
  const tokens = parseKeepTokens(prefs.keepVisible)
  assert.equal(decide({ kind: 'panel', label: '任务' }, prefs, tokens), false)
  assert.equal(decide({ kind: 'panel', label: '数据面板' }, prefs, tokens), true)
  const off = normalizePrefs({ enabled: false, keepVisible: '任务' })
  assert.equal(decide({ kind: 'panel', label: '任务' }, off, tokens), false)
})

test('planHide：原序返回、带 hide 标记、未知 kind 不收', () => {
  const prefs = normalizePrefs({})
  const plan = planHide([
    { id: 'a', kind: 'panel', label: '收藏' },
    { id: 'b', kind: 'weird', label: '神秘入口' },
    { id: 'c', kind: 'footer', label: '' },
  ], prefs)
  assert.deepEqual(plan.map((e) => e.id), ['a', 'b', 'c'])
  assert.equal(plan[0].hide, true)
  assert.equal(plan[1].hide, false)
  assert.equal(plan[2].hide, true)
  assert.deepEqual(planHide(null, prefs), [])
})

// ── 名称挑选 ──────────────────────────────────────────────────────────

test('pickLabel：aria > title > 文本，全空回「未命名」', () => {
  assert.equal(pickLabel('打开工艺库', '工艺库', '工艺库我的2'), '打开工艺库')
  assert.equal(pickLabel('', '工艺库', '工艺库我的2'), '工艺库')
  assert.equal(pickLabel('', '', '  数据\n面板  '), '数据 面板')
  assert.equal(pickLabel(null, undefined, ''), '未命名')
  assert.equal(pickLabel(null, undefined, 'x'.repeat(99)).length, 20)
})
