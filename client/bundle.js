/* Generated from client/{logic,index}.js by scripts/build-client.mjs — do not edit by hand.
 * Regenerate with: npm run build:client
 */
window.__ModuleLoader__.load({
  id: "@weibaohui/dsh-sidebar-tidy",
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" })
    var React = require("react")
    var __TidyLogic = (function () {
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
    return { LOCAL_KEY, DEFAULT_PREFS, normalizePrefs, parseKeepTokens, shouldKeep, decide, planHide, pickLabel }
    })();

    'use strict'

    /**
     * @weibaohui/dsh-sidebar-tidy — Browser half（侧栏收纳）。
     *
     * 会话新建锚点下方的入口分三类，全部收进一个菜单按钮：
     * - 面板行：宿主渲染的面板列表容器里的按钮；
     * - 家族行：各插件 DOM 注入到侧栏根的可点击行（自家/第三方一律识别，见 collect）；
     * - 底部入口：底部区块里非设置区容器的条目（设置区永不碰）。
     *
     * 零字面选择器设计——对宿主只依赖两类公开契约 + 少量结构事实：
     * 1. 契约 API：`locale.bind('sidebar')`（宿主侧栏自己的词典 NS，session.new.label /
     *    panels.label 等键随宿主语言动态取词）；'slots'/'locale' 服务名；'settings.section' 槽位。
     * 2. 结构事实：会话新建按钮存在（锚点）；面板列表 = 「直接子全是按钮」的容器；
     *    底部区块 = 根最后一个直接子元素（宿主渲染顺序 footer → settings）。
     *    dsh 0.3 起面板列表可能包在滚动容器里（scrollRegion > scrollArea > nav），
     *    底部区块内也有 actions > slot > item 多层包裹：含列表的容器是外壳、
     *    不是入口行；底部只收「透传后是单个可点击行」的条目，浮层组件（如高考黑板）
     *    绝不整块收起。
     * 锚点、根、面板列表、底部区全部动态推导：锚点 aria-label 经 sidebar 词典取词，
     * 根从锚点向上爬到「直接持有列表容器」的祖先，rail 态按根的几何宽度判定。
     * 找不到锚点/结构 → 插件静默待机（interval 续扫），绝不猜选择器。
     *
     * 交互：点菜单按钮弹出二级菜单（挂 body、模态层实色 token，明暗自动跟随），
     * 菜单项 = 被收按钮的图标/名称克隆，点击即对原按钮 .click()——各面板自己的
     * 中栏接管逻辑原样照跑。Esc / 点外关闭；rail 态按钮变纯图标、菜单从右弹出。
     *
     * 健壮性：隐藏用内联 style.display（React 重渲染只 diff 自己 vdom 的属性，
     * 不会抹掉）；节点被 React 重建则由 childList observer（root 直接子级，非
     * subtree）+ 2s 幂等重扫重放，绝不挂 childList+subtree 观察器（自旋大坑）。
     * 偏好存 localStorage（dsh-process PREFS_KEY 同款），设置页 section 即时生效。
     * 卸载时恢复一切被收元素并移除按钮与样式。
     *
     * logic.js 由构建脚本内联为 var __TidyLogic（PluginKit 同款裸名约定；相对路径
     * require 会被 client-modules 的静态 require 扫描拒载，绝不能写）。
     * React 是 loader 平台模块；契约测试下降级为最小 shim。
     */

    let __React = null
    try { __React = require('react') } catch {}
    if (!__React || typeof __React.createElement !== 'function') {
      __React = {
        createElement(type, props, ...kids) {
          return { type, props: props || {}, kids: kids.flat(9).filter(k => k !== null && k !== undefined && k !== false && k !== true) }
        },
        useState(init) { const v = [typeof init === 'function' ? init() : init]; return [v[0], x => { v[0] = typeof x === 'function' ? x(v[0]) : x }] },
        useEffect() {}, useMemo(fn) { return fn() }, useRef(v = null) { return { current: v } },
      }
    }
    const { createElement: h, useState } = __React

    const TIDY = typeof __TidyLogic !== 'undefined' ? __TidyLogic : null

    const CLIENT_NAME = '@weibaohui/dsh-sidebar-tidy'
    const ENTRY_ATTR = 'data-dsh-tidy-entry'
    const NS = 'settings.dshSidebarTidy'
    const SIDEBAR_LOCALE_NS = 'sidebar' // 宿主 dsh-client-ui-sidebar 的公开词典命名空间
    const POP_Z = 2147482000 // 与 dsh-fireworks 画布同档：高于一切内容、低于设置浮层即可（弹层点外即关）
    const SCAN_MS = 2000
    const RAIL_MAX_WIDTH = 120 // 几何 rail 判定：侧栏根窄于此值视为折叠轨道

    // ── i18n ─────────────────────────────────────────────────────────────────
    // 仅作回退：优先经 locale.bind(NS) 用宿主活跃语言取词，服务缺席才落到这里。

    const ZH = {
      nav: '侧栏收纳',
      title: '侧栏收纳',
      intro: '把会话新建锚点下方的面板行与各插件入口收进一个菜单按钮，点开二级菜单即用；改动即时生效。',
      enabled: '启用收纳',
      collapsePanels: '收起全局面板行',
      collapseFamily: '收起插件入口行',
      collapseFooter: '收起底部入口',
      buttonLabel: '菜单按钮文字（留空自动）',
      keepVisible: '保持显示（按名称）',
      keepVisibleHint: '名称包含任一关键词的入口保留在侧栏原位，不收进菜单。多个用逗号或换行分隔，例如：任务, 收藏',
      reset: '恢复默认',
      groupPanels: '全局面板',
      groupPlugins: '插件入口',
      groupFooter: '底部入口',
      autoLabelHint: '留空则跟随语言自动命名',
      unnamed: '未命名',
    }

    const EN = {
      nav: 'Sidebar Tidy',
      title: 'Sidebar Tidy',
      intro: 'Collapse panel rows and plugin entry rows into one menu button. Changes apply instantly.',
      enabled: 'Enable tidying',
      collapsePanels: 'Collapse global panel rows',
      collapseFamily: 'Collapse plugin entry rows',
      collapseFooter: 'Collapse footer entries',
      buttonLabel: 'Menu button label (blank = auto)',
      keepVisible: 'Keep visible (by name)',
      keepVisibleHint: 'Entries whose name contains any keyword stay in place. Separate with commas or newlines, e.g. Tasks, Files',
      reset: 'Reset to defaults',
      groupPanels: 'Global panels',
      groupPlugins: 'Plugin entries',
      groupFooter: 'Footer entries',
      autoLabelHint: 'Leave blank to name it automatically per language',
      unnamed: 'Unnamed',
    }

    const LOCALE_DICT = { zh: ZH, en: EN }

    // ── 样式（全 token，明暗自动跟随；rail 态由 JS 按几何宽度挂自有类）─────────

    const CSS = [
      /* 菜单按钮：复刻宿主面板行 .panelRow 的观感 */
      '.dsh-tidy-entry{box-sizing:border-box;border-radius:var(--dsw-radius-md,8px);min-height:36px;color:var(--dsw-alias-label-primary);font:inherit;font-size:14px;text-align:left;cursor:pointer;background:0 0;border:none;align-items:center;gap:8px;margin:2px 2px 8px;padding:7px 8px;line-height:22px;display:flex;width:calc(100% - 4px);position:relative}',
      '.dsh-tidy-entry:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.dsh-tidy-entry:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#4d6bfe));outline-offset:-2px}',
      '.dsh-tidy-glyph{flex:none;justify-content:center;align-items:center;display:inline-flex}',
      '.dsh-tidy-label{flex:1 1 auto;text-overflow:ellipsis;white-space:nowrap;overflow:hidden}',
      '.dsh-tidy-badge{flex:none;min-width:16px;text-align:center;font-size:11px;line-height:16px;padding:0 5px;border-radius:8px;background:var(--dsw-alias-state-business-primary,#4d6bfe);color:var(--dsw-alias-label-primary-inverted,#fff)}',
      '.dsh-tidy-badge:empty{display:none}',
      /* rail 态（JS 按根几何宽度判定后挂 .dsh-tidy-rail）：36px 纯图标 */
      '.dsh-tidy-entry.dsh-tidy-rail{width:36px;height:36px;min-width:36px;margin:0 0 12px;padding:0;justify-content:center;gap:0}',
      '.dsh-tidy-entry.dsh-tidy-rail .dsh-tidy-label,.dsh-tidy-entry.dsh-tidy-rail .dsh-tidy-badge{display:none}',
      /* 二级菜单：挂 body 的浮层。背景必须不透明——menu-surface-fill 实测是半透明色
         （#43454a73，宿主菜单自带毛玻璃垫层），直接用会透字（dsh-dashboard §10.4 同坑）；
         bg-layer-2 是模态层实色 token，明暗主题各自有值 */
      '.dsh-tidy-pop{position:fixed;z-index:' + POP_Z + ';box-sizing:border-box;min-width:200px;max-width:280px;overflow:auto;border-radius:10px;border:0.5px solid var(--dsw-alias-border-l2,rgba(0,0,0,.12));background:var(--dsw-alias-bg-layer-2,#fff);box-shadow:0 12px 32px rgba(0,0,0,.35);padding:6px;font-size:14px;color:var(--dsw-alias-label-primary)}',
      '.dsh-tidy-pop-head{font-size:11px;line-height:16px;opacity:.55;padding:7px 8px 3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',
      '.dsh-tidy-item{display:flex;align-items:center;gap:8px;width:100%;min-height:34px;border:none;background:transparent;color:inherit;font:inherit;text-align:left;padding:6px 8px;border-radius:var(--dsw-radius-md,8px);cursor:pointer}',
      '.dsh-tidy-item:hover{background:var(--dsw-alias-interactive-bg-hover)}',
      '.dsh-tidy-item:focus-visible{outline:var(--dsw-focus-ring-width,2px) solid var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary,#4d6bfe));outline-offset:-2px}',
      '.dsh-tidy-ico{flex:none;width:18px;height:18px;justify-content:center;align-items:center;display:inline-flex}',
      '.dsh-tidy-ico svg{width:16px;height:16px}',
      '.dsh-tidy-lbl{flex:1 1 auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.dsh-tidy-dot{flex:none;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-business-primary,#4d6bfe)}',
      '.dsh-tidy-letter{flex:none;width:16px;height:16px;border-radius:50%;border:1px solid var(--dsw-alias-border-l2,rgba(0,0,0,.15));font-size:10px;line-height:14px;text-align:center;opacity:.75}',
    ].join('\n')

    // ── 结构发现（零字面选择器）──────────────────────────────────────────────

    /** 宿主 sidebar 词典取词；键缺失/服务缺席返回 null（translate 对缺失键回显键名）。 */
    function makeSidebarLocale(locale) {
      if (!locale || typeof locale.bind !== 'function') return () => null
      try {
        const t = locale.bind(SIDEBAR_LOCALE_NS)
        return (key) => {
          let v = null
          try { v = t(key) } catch { return null }
          return typeof v === 'string' && v && v !== key ? v : null
        }
      } catch { return () => null }
    }

    /** 列表型容器：nav/导航角色，或「有 aria-label 且直接子元素全是按钮」。 */
    function isListLike(el) {
      if (!(el instanceof HTMLElement)) return false
      if (el.tagName === 'NAV' || el.getAttribute('role') === 'navigation') {
        return el.querySelectorAll('button').length > 0
      }
      const kids = Array.from(el.children).filter((c) => c instanceof HTMLElement)
      return !!el.getAttribute('aria-label') && kids.length > 0 && kids.every((c) => c.tagName === 'BUTTON')
    }

    /** 广度优先取最浅的列表型容器（宿主把面板列表渲染为根的直接子元素）。 */
    function findPanelList(root) {
      const queue = [root]
      for (let depth = 0; depth < 4 && queue.length; depth++) {
        const level = queue.splice(0)
        for (const el of level) {
          for (const child of el.children) {
            if (isListLike(child)) return child
            queue.push(child)
          }
        }
      }
      return null
    }

    /** 从锚点向上找侧栏根：第一个「直接持有列表容器或 ≥5 个直接子元素」的祖先（≤5 层）。 */
    function findRootFor(anchor) {
      let node = anchor.parentElement
      for (let i = 0; node && node !== document.body && i < 5; i++, node = node.parentElement) {
        if (findPanelList(node) || node.children.length >= 5) return node
      }
      return anchor.parentElement
    }

    /** 全局发现：锚点 aria-label 经 sidebar 词典动态取词；多候选取验证通过者。 */
    function discover(sb) {
      const label = sb('session.new.label')
      if (!label) return null
      const candidates = Array.from(document.querySelectorAll('button[aria-label]'))
        .filter((b) => b.getAttribute('aria-label') === label)
      for (let i = candidates.length - 1; i >= 0; i--) {
        const root = findRootFor(candidates[i])
        if (root && root !== document.body) return { root, anchor: candidates[i] }
      }
      return null
    }

    function isClickableRow(el) {
      return el.tagName === 'BUTTON' || el.getAttribute('role') === 'button'
    }

    /** 入口行判定：元素本身或经单子链（≤4 层）透传后命中的可点击行；否则不是入口。 */
    function findEntryRow(el, maxDepth = 4) {
      let node = el
      for (let i = 0; i < maxDepth && node; i++) {
        if (isClickableRow(node)) return node
        const kids = Array.from(node.children || []).filter((c) => c instanceof HTMLElement)
        if (kids.length !== 1) return null
        node = kids[0]
      }
      return node && isClickableRow(node) ? node : null
    }

    /**
     * 递归下探判定：只进入「槽位列表」形态的容器（多个子项，且子项不是直接可点击行），
     * 或「直接子项全是可点击行」的行列表；含直接按钮与内容面板的混合多子结构是浮层组件，
     * 单子链包裹层是插件根节点，均到此为止，避免把浮层内部控件误当底部入口。
     */
    function canDescend(el) {
      const kids = Array.from(el.children || []).filter((c) => c instanceof HTMLElement)
      if (kids.length === 0) return false
      const directRows = kids.filter((k) => isClickableRow(k))
      if (directRows.length > 0) return directRows.length === kids.length
      return kids.length > 1
    }

    /**
     * 收集三类条目。只读，不改 DOM。
     * 家族行 = 锚点之后、面板列表之前的可点击根子元素（含「容器内是按钮」的包裹型
     * 注入——整块收起、点击透传内部按钮），不依赖任何插件的 data 属性。
     * 底部条目 = 底部区块（根最后一个直接子元素）内、非末位容器里的条目；
     * 末位容器是设置区（宿主渲染顺序 footer → settings），永不碰。
     */
    function collect(root, anchor, btn) {
      const list = findPanelList(root)
      const footBlock = root.lastElementChild
      const family = []
      if (anchor) {
        let past = false
        for (const el of root.children) {
          if (!past) {
            if (el === anchor || el.contains(anchor)) past = true
            continue
          }
          // 含面板列表的容器（0.3 的 scrollRegion 等）是列表外壳而非入口行：
          // 遇到即停，否则会把整条面板列表/底部区当家族行整块收起。
          if (list && (el === list || el.contains(list))) break
          if (footBlock && (el === footBlock || el.contains(footBlock))) break
          if (el === btn || el.hasAttribute(ENTRY_ATTR)) continue
          if (isClickableRow(el)) family.push({ el, clickEl: el })
          else {
            const inner = el.querySelector('button')
            if (inner && !inner.hasAttribute(ENTRY_ATTR)) family.push({ el, clickEl: inner })
          }
        }
      }
      const panelRows = (list ? Array.from(list.querySelectorAll('button')) : [])
        .filter((b) => !b.hasAttribute(ENTRY_ATTR))
        .map((el) => ({ el, clickEl: el }))
      let footItems = []
      let footTitle = null
      if (footBlock && footBlock !== list && !footBlock.contains(anchor) && !footBlock.contains(list)) {
        const containers = Array.from(footBlock.children).filter((c) => c instanceof HTMLElement)
        const collapsible = containers.length >= 2 ? containers.slice(0, -1) : []
        const walk = (parent, depth) => {
          for (const item of parent.children) {
            if (!(item instanceof HTMLElement) || item.hasAttribute(ENTRY_ATTR)) continue
            const row = findEntryRow(item)
            if (row) { footItems.push({ el: item, clickEl: row }); continue }
            // 只有槽位列表形态的容器才继续下探；浮层与单子链插件根不进入。
            if (depth < 4 && canDescend(item)) walk(item, depth + 1)
          }
        }
        for (const c of collapsible) {
          if (c.hasAttribute(ENTRY_ATTR)) continue
          if (!footTitle) footTitle = c.getAttribute('aria-label')
          walk(c, 0)
        }
      }
      return { anchor, list, family, panelRows, footItems, footTitle }
    }

    function setHidden(el, hidden) {
      if (!el || el.hasAttribute(ENTRY_ATTR)) return
      if (hidden) {
        if (el.dataset.tidyHidden !== '1') {
          el.dataset.tidyHidden = '1'
          el.style.display = 'none'
        }
      } else if (el.dataset.tidyHidden === '1') {
        delete el.dataset.tidyHidden
        el.style.removeProperty('display')
      }
    }

    /** 应用本轮隐藏方案，并恢复上一轮被隐藏、本轮已不在方案里的节点。 */
    function applyHiddenPlan(plan, list, hideList, previous) {
      const next = new Set()
      for (const e of plan) {
        setHidden(e.el, e.hide)
        if (e.hide) next.add(e.el)
      }
      if (list) {
        setHidden(list, hideList)
        if (hideList) next.add(list)
      }
      for (const el of previous) {
        if (!next.has(el)) setHidden(el, false)
      }
      return next
    }

    function isActive(el) {
      if (el.getAttribute('aria-current') === 'page') return true
      if (el.getAttribute('data-active') === 'true') return true
      const cls = typeof el.className === 'string' ? el.className : ''
      return /Active/.test(cls)
    }

    function letterBadge(label) {
      const s = document.createElement('span')
      s.className = 'dsh-tidy-letter'
      const first = String(label || '').trim().charAt(0)
      s.textContent = (first || '·').toUpperCase()
      return s
    }

    const ICON = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
      '<rect x="1.5" y="1.5" width="5" height="5" rx="1.5" stroke="currentColor" stroke-width="1.4"/>' +
      '<rect x="9.5" y="1.5" width="5" height="5" rx="1.5" stroke="currentColor" stroke-width="1.4"/>' +
      '<rect x="1.5" y="9.5" width="5" height="5" rx="1.5" stroke="currentColor" stroke-width="1.4"/>' +
      '<rect x="9.5" y="9.5" width="5" height="5" rx="1.5" stroke="currentColor" stroke-width="1.4"/></svg>'

    // ── 应用主体 ─────────────────────────────────────────────────────────────

    function createApp(t, sb) {
      const store = {
        prefs: loadPrefs(),
        listeners: new Set(),
      }
      let disposed = false
      let root = null
      let anchor = null
      let isRail = false
      let btn = null
      let pop = null
      let styleEl = null
      let scanTimer = 0
      let rootMo = null
      let hiddenNodes = new Set()
      const offDoc = []

      function loadPrefs() {
        try { return TIDY.normalizePrefs(JSON.parse(localStorage.getItem(TIDY.LOCAL_KEY))) } catch { return { ...TIDY.DEFAULT_PREFS } }
      }

      function savePrefs(next) {
        store.prefs = TIDY.normalizePrefs(next)
        try { localStorage.setItem(TIDY.LOCAL_KEY, JSON.stringify(store.prefs)) } catch { /* 隐身模式等 */ }
        for (const fn of [...store.listeners]) { try { fn(store.prefs) } catch {} }
        scan()
      }

      function ensureStyle() {
        if (styleEl && styleEl.isConnected) return
        styleEl = document.createElement('style')
        styleEl.id = 'dsh-tidy-style'
        styleEl.textContent = CSS
        document.head.appendChild(styleEl)
      }

      function placeBtn(r, a) {
        if (!btn) {
          btn = document.createElement('button')
          btn.type = 'button'
          btn.setAttribute(ENTRY_ATTR, '')
          btn.className = 'dsh-tidy-entry'
          btn.setAttribute('aria-haspopup', 'menu')
          btn.innerHTML = '<span class="dsh-tidy-glyph">' + ICON + '</span>' +
            '<span class="dsh-tidy-label"></span>' +
            '<span class="dsh-tidy-badge"></span>'
          btn.addEventListener('click', (e) => {
            e.stopPropagation()
            if (pop) closePop()
            else openPop()
          })
        }
        const text = store.prefs.buttonLabel || t('nav')
        const label = btn.querySelector('.dsh-tidy-label')
        if (label && label.textContent !== text) {
          label.textContent = text
          btn.setAttribute('aria-label', text)
        }
        if (btn.isConnected && r.contains(btn)) return
        if (a) {
          let base = a
          while (base.parentElement && base.parentElement !== r) base = base.parentElement
          if (base.parentElement === r) { r.insertBefore(btn, base.nextSibling); return }
        }
        r.insertBefore(btn, r.firstChild)
      }

      /** 幂等重扫：重放隐藏、补位按钮、更新徽标。任何一步都不 throw。 */
      function scan() {
        if (disposed) return
        try {
          if (pop && (!btn || !btn.isConnected)) closePop()
          if (!anchor || !anchor.isConnected || !root || !root.isConnected || !root.contains(anchor)) {
            root = null
            anchor = null
          }
          if (!anchor) {
            const found = discover(sb)
            if (found) { root = found.root; anchor = found.anchor }
          }
          if (!root || !anchor) {
            if (pop) closePop()
            hiddenNodes = applyHiddenPlan([], null, false, hiddenNodes)
            return
          }
          ensureStyle()
          placeBtn(root, anchor)
          if (rootMo) { try { rootMo.disconnect() } catch {} rootMo.observe(root, { childList: true }) }

          const c = collect(root, anchor, btn)
          const mk = (e, kind) => ({
            el: e.el,
            clickEl: e.clickEl,
            kind,
            label: TIDY.pickLabel(e.clickEl.getAttribute('aria-label'), e.clickEl.getAttribute('title'), e.clickEl.textContent),
          })
          const entries = [
            ...c.panelRows.map((e) => mk(e, 'panel')),
            ...c.family.map((e) => mk(e, 'family')),
            ...c.footItems.map((e) => mk(e, 'footer')),
          ]
          const plan = TIDY.planHide(entries, store.prefs)
          let hiddenCount = 0
          const hiddenByKind = { panel: 0, family: 0, footer: 0 }
          for (const e of plan) {
            if (e.hide) { hiddenCount++; hiddenByKind[e.kind]++ }
          }
          // 行全收后容器别留空壳
          const hideList = !!(c.list && c.panelRows.length > 0 && hiddenByKind.panel === c.panelRows.length)
          hiddenNodes = applyHiddenPlan(plan, c.list, hideList, hiddenNodes)
          if (btn) {
            btn.style.display = store.prefs.enabled && hiddenCount > 0 ? '' : 'none'
            const badge = btn.querySelector('.dsh-tidy-badge')
            if (badge) badge.textContent = hiddenCount > 0 ? String(hiddenCount) : ''
          }
          // rail 态按根的几何宽度判定（零类名假设）；翻转时收起弹层
          const rail = root.getBoundingClientRect().width < RAIL_MAX_WIDTH
          if (rail !== isRail) { isRail = rail; if (pop) closePop() }
          if (btn) btn.classList.toggle('dsh-tidy-rail', isRail)
          if (pop) positionPop()
        } catch (e) {
          try { console.error('[dsh-sidebar-tidy] scan:', e) } catch {}
        }
      }

      // ── 二级菜单 ───────────────────────────────────────────────────────────

      function openPop() {
        closePop()
        if (!store.prefs.enabled) return
        if (!root || !anchor || !root.isConnected || !anchor.isConnected) return
        const c = collect(root, anchor, btn)
        const mk = (e, kind) => ({
          el: e.el,
          clickEl: e.clickEl,
          kind,
          label: TIDY.pickLabel(e.clickEl.getAttribute('aria-label'), e.clickEl.getAttribute('title'), e.clickEl.textContent),
        })
        const entries = [
          ...c.panelRows.map((e) => mk(e, 'panel')),
          ...c.family.map((e) => mk(e, 'family')),
          ...c.footItems.map((e) => mk(e, 'footer')),
        ]
        const plan = TIDY.planHide(entries, store.prefs)
        const items = plan.filter((e) => e.hide && e.el.isConnected)
        if (items.length === 0) return

        // 组标题动态化：面板组读面板列表容器的 aria-label，底部组读其容器 aria-label
        const groupTitle = {
          panel: (c.list && c.list.getAttribute('aria-label')) || t('groupPanels'),
          family: t('nav'),
          footer: c.footTitle || t('groupFooter'),
        }

        const box = document.createElement('div')
        box.className = 'dsh-tidy-pop'
        box.setAttribute('role', 'menu')
        const head = document.createElement('div')
        head.className = 'dsh-tidy-pop-head'
        head.textContent = t('nav') + ' · ' + items.length
        box.appendChild(head)

        let lastKind = null
        for (const it of items) {
          if (it.kind !== lastKind) {
            const gh = document.createElement('div')
            gh.className = 'dsh-tidy-pop-head'
            gh.textContent = groupTitle[it.kind] || t('groupPlugins')
            box.appendChild(gh)
            lastKind = it.kind
          }
          const item = document.createElement('button')
          item.type = 'button'
          item.className = 'dsh-tidy-item'
          item.setAttribute('role', 'menuitem')
          const ico = document.createElement('span')
          ico.className = 'dsh-tidy-ico'
          const svg = it.clickEl.querySelector('svg')
          try { ico.appendChild(svg ? svg.cloneNode(true) : letterBadge(it.label)) } catch { ico.appendChild(letterBadge(it.label)) }
          const lbl = document.createElement('span')
          lbl.className = 'dsh-tidy-lbl'
          lbl.textContent = it.label || t('unnamed')
          item.appendChild(ico)
          item.appendChild(lbl)
          if (isActive(it.clickEl)) item.appendChild(Object.assign(document.createElement('span'), { className: 'dsh-tidy-dot' }))
          item.addEventListener('click', () => {
            closePop()
            try { it.clickEl.click() } catch {}
          })
          box.appendChild(item)
        }

        document.body.appendChild(box)
        pop = box
        positionPop()
        const onDown = (ev) => {
          if (!pop) return
          const target = ev.target
          if (pop.contains(target)) return
          if (btn && btn.contains(target)) return
          closePop()
        }
        const onKey = (ev) => { if (ev && ev.key === 'Escape') closePop() }
        const onResize = () => closePop()
        document.addEventListener('pointerdown', onDown, true)
        document.addEventListener('keydown', onKey, true)
        window.addEventListener('resize', onResize)
        offDoc.push(() => {
          document.removeEventListener('pointerdown', onDown, true)
          document.removeEventListener('keydown', onKey, true)
          window.removeEventListener('resize', onResize)
        })
        if (btn) btn.setAttribute('aria-expanded', 'true')
      }

      function positionPop() {
        if (!pop || !btn || !btn.isConnected) return
        const r = btn.getBoundingClientRect()
        pop.style.visibility = 'hidden'
        const pw = pop.offsetWidth
        const ph = pop.offsetHeight
        const vw = window.innerWidth || 1280
        const vh = window.innerHeight || 800
        let top = r.bottom + 6
        if (top + ph > vh - 8) top = Math.max(8, r.top - ph - 6)
        let left = isRail ? r.right + 8 : r.left
        left = Math.min(Math.max(8, left), Math.max(8, vw - pw - 8))
        pop.style.left = left + 'px'
        pop.style.top = top + 'px'
        pop.style.visibility = ''
      }

      function closePop() {
        if (btn) btn.removeAttribute('aria-expanded')
        if (!pop) return
        const box = pop
        pop = null
        try { box.remove() } catch {}
        for (const fn of offDoc.splice(0)) { try { fn() } catch {} }
      }

      // ── 生命周期 ───────────────────────────────────────────────────────────

      function start() {
        rootMo = new MutationObserver(() => { if (!disposed) scan() })
        scan()
        scanTimer = setInterval(scan, SCAN_MS)
      }

      function dispose() {
        if (disposed) return
        disposed = true
        clearInterval(scanTimer)
        try { rootMo && rootMo.disconnect() } catch {}
        closePop()
        try {
          document.querySelectorAll('[data-tidy-hidden]').forEach((el) => {
            delete el.dataset.tidyHidden
            el.style.removeProperty('display')
          })
        } catch {}
        hiddenNodes.clear()
        try { btn && btn.remove() } catch {}
        try { styleEl && styleEl.remove() } catch {}
        btn = null
        styleEl = null
        root = null
        anchor = null
      }

      start()

      return {
        store,
        savePrefs,
        dispose,
        /** 诊断钩子（真实浏览器 console 手测用） */
        __debug: () => ({ root: !!root, anchor: !!anchor, rail: isRail, placed: !!(btn && btn.isConnected), pop: !!pop, prefs: store.prefs }),
      }
    }

    // ── 设置页 section ───────────────────────────────────────────────────────

    const rowStyle = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '7px 0' }
    const labelStyle = { fontSize: 13 }

    function boolRow(text, value, onChange) {
      return h('label', { style: rowStyle },
        h('span', { style: labelStyle }, text),
        h('input', {
          type: 'checkbox',
          checked: value === true,
          onChange: (e) => onChange(!!(e && e.target && e.target.checked)),
          style: { accentColor: 'var(--dsw-alias-state-business-primary,#4d6bfe)', width: 15, height: 15 },
        }))
    }

    function textRow(text, hint, value, onChange, multiline, placeholder) {
      const shared = {
        value,
        onChange: (e) => onChange(String((e && e.target && e.target.value) || '')),
        placeholder,
        style: { flex: 1, minWidth: 0, boxSizing: 'border-box', fontSize: 13, padding: '6px 8px', borderRadius: 8, border: '0.5px solid var(--dsw-alias-border-l2,rgba(0,0,0,.15))', background: 'transparent', color: 'var(--dsw-alias-label-primary)' },
      }
      const field = multiline ? h('textarea', { ...shared, rows: 2, resize: 'vertical' }) : h('input', shared)
      return h('div', { style: { padding: '7px 0' } },
        h('div', { style: { ...rowStyle, paddingTop: 0 } }, h('span', { style: labelStyle }, text), field),
        hint && h('div', { style: { fontSize: 12, opacity: 0.55, lineHeight: '18px' } }, hint))
    }

    function SettingsPanel({ t, app }) {
      const [draft, setDraft] = useState(() => app.store.prefs)
      const apply = (patch) => {
        const next = TIDY.normalizePrefs({ ...draft, ...patch })
        setDraft(next)
        app.savePrefs(next)
      }
      return h('div', { style: { maxWidth: 560, fontSize: 13, color: 'var(--dsw-alias-label-primary)' } },
        h('h3', { style: { margin: '0 0 4px', fontSize: 15 } }, t('title')),
        h('p', { style: { margin: '0 0 10px', opacity: 0.6, lineHeight: '20px' } }, t('intro')),
        boolRow(t('enabled'), draft.enabled, (v) => apply({ enabled: v })),
        boolRow(t('collapsePanels'), draft.collapsePanels, (v) => apply({ collapsePanels: v })),
        boolRow(t('collapseFamily'), draft.collapseFamily, (v) => apply({ collapseFamily: v })),
        boolRow(t('collapseFooter'), draft.collapseFooter, (v) => apply({ collapseFooter: v })),
        textRow(t('buttonLabel'), t('autoLabelHint'), draft.buttonLabel, (v) => apply({ buttonLabel: v }), false, t('nav')),
        textRow(t('keepVisible'), t('keepVisibleHint'), draft.keepVisible, (v) => apply({ keepVisible: v }), true, ''),
        h('button', {
          type: 'button',
          onClick: () => { const next = TIDY.normalizePrefs({}); setDraft(next); app.savePrefs(next) },
          style: { marginTop: 6, padding: '5px 12px', fontSize: 13, borderRadius: 8, border: '0.5px solid var(--dsw-alias-border-l2,rgba(0,0,0,.2))', background: 'transparent', color: 'var(--dsw-alias-label-primary)', cursor: 'pointer' },
        }, t('reset')))
    }

    // ── 插件入口 ─────────────────────────────────────────────────────────────

    let activeTeardown = null

    module.exports = {
      name: CLIENT_NAME,
      inject: ['slots', 'locale'],
      __internals: { collect, findEntryRow, applyHiddenPlan },

      apply(ctx) {
        const slots = ctx.get('slots')
        const locale = ctx.get('locale')
        const tRaw = locale && typeof locale.bind === 'function' ? locale.bind(NS) : null
        const t = (key) => {
          const out = (tRaw && tRaw(key)) || ZH[key] || key
          return String(out)
        }
        if (locale && typeof locale.register === 'function') {
          try { ctx.effect(() => locale.register(NS, LOCALE_DICT)) } catch { /* locale 缺席不致命 */ }
        }
        const sb = makeSidebarLocale(locale)

        // 同页重复 apply（重建/热重载）：先拆掉上一次挂载，避免残留失效的按钮
        if (typeof activeTeardown === 'function') { try { activeTeardown() } catch {} activeTeardown = null }

        const app = createApp(t, sb)
        ctx.effect(() => () => { try { app.dispose() } catch {} }, 'dsh-sidebar-tidy: dom')

        if (slots) {
          try {
            slots.inject('settings.section', () => slots.register(
              {
                name: 'settings.section',
                id: CLIENT_NAME,
                order: 90,
                label: () => t('nav'),
                locale: NS,
              },
              () => h(SettingsPanel, { t, app }),
            ))
          } catch (e) { console.error('[dsh-sidebar-tidy] settings section:', e) }
        }

        activeTeardown = () => app.dispose()
      },
    }
    return module.exports
  }
})
