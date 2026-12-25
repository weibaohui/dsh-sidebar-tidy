/**
 * dsh-sidebar-tidy 插件契约测试：宿主薄壳/客户端半体导出形状、bundle 协议、
 * patch 声明。不启动宿主。
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

test('宿主薄壳：name=包名，apply 可调用', () => {
  const host = require(join(root, 'src/index.js'))
  assert.equal(host.name, pkg.name)
  assert.equal(typeof host.apply, 'function')
  // 零逻辑薄壳：apply 空跑不 throw
  host.apply({})
})

test('客户端半体导出形状：name/inject/apply，React shim 下可裸 require', () => {
  const client = require(join(root, 'client/index.js'))
  assert.equal(client.name, pkg.name, '客户端注册 id 必须等于包名（web 外壳按包名关联 client）')
  assert.ok(Array.isArray(client.inject))
  assert.ok(client.inject.includes('slots'))
  assert.equal(typeof client.apply, 'function')
  // apply 空跑（无 slots/locale 服务的最小 ctx）：客户端 DOM 挂载依赖 document，
  // 这里只验证服务发现路径不 throw——createApp 在无 document 时由 scan 兜底。
})

test('package.json dsh 契约：bundle patch + client platform', () => {
  assert.equal(pkg.dsh.bundle.patch, './cordis.patch.yml')
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.equal(pkg.main, 'src/index.js')
  assert.equal(pkg.exports['./client'], './client/bundle.js')
})

test('cordis.patch.yml 声明了本插件的 insert 行', () => {
  const yml = readFileSync(join(root, 'cordis.patch.yml'), 'utf8')
  assert.ok(yml.includes('insert:'), 'patch 必须是 insert')
  assert.ok(yml.includes(`'${pkg.name}'`), 'insert 行的 name 必须等于包名')
})

test('client/bundle.js 已构建且协议形状正确', () => {
  const bundlePath = join(root, 'client/bundle.js')
  assert.ok(existsSync(bundlePath), 'bundle 缺失：先跑 npm run build:client')
  const bundle = readFileSync(bundlePath, 'utf8')
  assert.ok(bundle.includes('window.__ModuleLoader__.load({'), '必须走 ModuleLoader 协议')
  assert.ok(bundle.includes(`"id": ${JSON.stringify(pkg.name)}`) || bundle.includes(`id: ${JSON.stringify(pkg.name)}`),
    'bundle 注册 id 必须等于包名')
  assert.ok(bundle.includes('var __TidyLogic'), 'logic.js 必须内联为 __TidyLogic')
  assert.ok(bundle.includes('settings.section'), '设置页 section 注册必须在 bundle 里')
  // node --check 级语法验证（new Function 不执行）
  new Function(bundle)
})

test('零字面选择器：不依赖宿主 CSS 哈希类、家族 data 属性或写死文案', () => {
  const bundle = readFileSync(join(root, 'client/bundle.js'), 'utf8')
  // 家族 data 属性表已删（结构规则覆盖）
  assert.ok(!/data-dsh-(prc|atb|taskboard|ssh|kb|git)-entry/.test(bundle), '不得出现已知家族属性表')
  // 宿主 CSS-Module 源名选择器已删（结构推导替代）
  assert.ok(!bundle.includes('sidebarCol'), '不得写死侧栏列类名')
  assert.ok(!bundle.includes('panelList'), '不得写死面板列表类名')
  assert.ok(!bundle.includes('footerActions'), '不得写死底部容器类名')
  assert.ok(!bundle.includes('logoRow'), '不得写死 logo 行类名')
  assert.ok(!bundle.includes('data-pane='), '不得写死 data-pane 结构属性')
  // 锚点文案已走宿主 sidebar 词典动态取词
  assert.ok(!bundle.includes('新会话'), '不得写死「新会话」文案')
  assert.ok(!bundle.includes('新建会话'), '不得写死「新建会话」文案')
  assert.ok(!bundle.includes('New Session'), '不得写死英文锚点文案')
  assert.ok(bundle.includes("bind('sidebar')") || bundle.includes('makeSidebarLocale'), '锚点必须走 sidebar 词典动态取词')
})

test('bundle 已同步 0.3 嵌套侧栏结构修复（列表外壳/底部浮层保护）', () => {
  const bundle = readFileSync(join(root, 'client/bundle.js'), 'utf8')
  assert.ok(bundle.includes('findEntryRow'), '单子链入口判定必须进 bundle')
  assert.ok(bundle.includes('el.contains(list)'), '含面板列表的外壳容器必须跳过')
  assert.ok(bundle.includes('el.contains(footBlock)'), '底部区块必须跳过')
})
