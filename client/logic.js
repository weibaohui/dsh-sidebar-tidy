'use strict'

/**
 * dsh-sidebar-tidy — 纯逻辑（无 DOM 依赖，node:test 直测）
 *
 * 偏好归一化、白名单解析、「这个入口该不该收进菜单」的判定。
 * DOM 扫描/隐藏在 client/index.js；本模块只吃普通对象，保持可离线测。
 *
 * 构建期整段内联进 bundle 工厂作用域（var __TidyLogic = (function(){…})()），
 * 末尾的 module.exports 守卫行会被构建脚本剥掉。
 */

/** localStorage 键（dsh-process PREFS_KEY 同款约定）。 */
const LOCAL_KEY = 'dsh-tidy:prefs'

const DEFAULT_PREFS = Object.freeze({
  enabled: true,        // 总开关：false 时全部还原、按钮隐藏
  collapsePanels: true, // 收起全局面板行（任务/数据面板/收藏…）
  collapseFamily: true, // 收起插件入口行（锚点下方 DOM 注入的家族块）
  collapseFooter: true, // 收起底部入口（设置区不碰）
  keepVisible: '',      // 白名单：名称包含即保留原位（逗号/顿号/换行分隔）
  buttonLabel: '',      // 菜单按钮文字：'' = 自动（跟随宿主语言显示插件名）
})

/** 字符串字段兜底：非字符串回退默认，超长截断。 */
function textOr(raw, fallback, max) {
  if (typeof raw !== 'string') return fallback
  const v = raw.trim()
  if (!v) return fallback
  return v.slice(0, max)
}

/** 三态布尔：undefined 回退默认；'true'/'1' 宽松认 true。 */
function boolOr(raw, fallback) {
  if (raw === undefined || raw === null) return fallback
  if (raw === true || raw === 'true' || raw === 1 || raw === '1') return true
  if (raw === false || raw === 'false' || raw === 0 || raw === '0') return false
  return fallback
}

/** 任意脏输入 → 合法偏好。永不 throw。buttonLabel 允许 ''（自动命名）。 */
function normalizePrefs(raw) {
  const src = raw && typeof raw === 'object' ? raw : {}
  const label = typeof src.buttonLabel === 'string' ? src.buttonLabel.trim().slice(0, 12) : DEFAULT_PREFS.buttonLabel
  return {
    enabled: boolOr(src.enabled, DEFAULT_PREFS.enabled),
    collapsePanels: boolOr(src.collapsePanels, DEFAULT_PREFS.collapsePanels),
    collapseFamily: boolOr(src.collapseFamily, DEFAULT_PREFS.collapseFamily),
    collapseFooter: boolOr(src.collapseFooter, DEFAULT_PREFS.collapseFooter),
    keepVisible: textOr(src.keepVisible, DEFAULT_PREFS.keepVisible, 400),
    buttonLabel: label,
  }
}

/** 白名单文本 → 小写 token 数组（逗号/中文逗号/顿号/分号/换行都算分隔）。 */
function parseKeepTokens(keepVisible) {
  if (typeof keepVisible !== 'string') return []
  return keepVisible
    .split(/[,，、;；\n]+/)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
}

/** 名称是否命中白名单（token 是名称的子串即命中，大小写不敏感）。 */
function shouldKeep(label, keepTokens) {
  const l = String(label || '').toLowerCase()
  if (!l) return false
  return keepTokens.some((tok) => l.includes(tok))
}

const SCOPE_KEY_OF = Object.freeze({
  panel: 'collapsePanels',
  family: 'collapseFamily',
  footer: 'collapseFooter',
})

/**
 * 判定单个入口是否收进菜单。entry: { kind, label }。
 * 未启用了 / 范围没开 / 白名单命中 → 不收。
 */
function decide(entry, prefs, keepTokens) {
  if (!prefs || !prefs.enabled) return false
  const scopeKey = SCOPE_KEY_OF[entry.kind]
  if (!scopeKey || prefs[scopeKey] !== true) return false
  if (shouldKeep(entry.label, keepTokens)) return false
  return true
}

/**
 * 批量出方案：entries: [{ id, kind, label }] → 带 hide 标记的同一数组
 * （原序返回，顺序即侧栏视觉顺序，菜单分组由 DOM 层做）。
 */
function planHide(entries, prefs) {
  const list = Array.isArray(entries) ? entries : []
  const keepTokens = parseKeepTokens(prefs && prefs.keepVisible)
  return list.map((e) => ({
    ...e,
    hide: decide(e, prefs, keepTokens),
  }))
}

/**
 * 从入口元素的三类标签来源挑菜单显示名（优先级 aria-label → title → 文本）。
 * 纯函数：DOM 层负责取值传入。空文本回退「未命名」。
 */
function pickLabel(ariaLabel, title, text) {
  const a = typeof ariaLabel === 'string' ? ariaLabel.trim() : ''
  if (a) return a
  const t = typeof title === 'string' ? title.trim() : ''
  if (t) return t
  const x = typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : ''
  return x.slice(0, 20) || '未命名'
}

if (typeof module !== 'undefined' && module.exports) module.exports = { LOCAL_KEY, DEFAULT_PREFS, normalizePrefs, parseKeepTokens, shouldKeep, decide, planHide, pickLabel }
