/**
 * Build `client/bundle.js` from client/logic.js + client/index.js。
 *
 * 静态安装产物遵循 client-modules bundle 协议：
 * `window.__ModuleLoader__.load({ id, factory })` 注册一个惰性 CommonJS
 * 工厂，factory 接收的 require 解析框架模块（react 是平台模块；其余内联）。
 * logic.js 以 `var __TidyLogic = (function(){…})()` 形式内联进 factory 作用域
 * （dsh-ambient 同款内联方案），index.js 以裸名 `__TidyLogic` 引用。
 *
 * 从 logic.js 剥掉 node-only 外壳：`'use strict'` prologue 与
 * `module.exports` 守卫行（否则会在 IIFE 里残留无意义赋值）。
 *
 * Run: `npm run build:client`
 */

import { readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = dirname(fileURLToPath(import.meta.url))
const pkg = JSON.parse(readFileSync(join(here, '..', 'package.json'), 'utf8'))

const LOGIC_EXPORTS = 'LOCAL_KEY, DEFAULT_PREFS, normalizePrefs, parseKeepTokens, shouldKeep, decide, planHide, pickLabel'

const logic = readFileSync(join(here, '..', 'client', 'logic.js'), 'utf8')
  .replace(/^'use strict'\s*/, '')
  .replace(/^if \(typeof module[^\n]*\n/gm, '')
  .trim()
const source = readFileSync(join(here, '..', 'client', 'index.js'), 'utf8').trim()

const banner = `/* Generated from client/{logic,index}.js by scripts/build-client.mjs — do not edit by hand.
 * Regenerate with: npm run build:client
 */
window.__ModuleLoader__.load({
  id: ${JSON.stringify(pkg.name)},
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" })
    var React = require("react")
`

const footer = `
    return module.exports
  }
})
`

const indent = (code) => code
  .split('\n')
  .map((line) => (line.length === 0 ? line : '    ' + line))
  .join('\n')

const logicBlock = [
  '    var __TidyLogic = (function () {',
  indent(logic),
  `    return { ${LOGIC_EXPORTS} }`,
  '    })();',
].join('\n')

const body = logicBlock + '\n\n' + indent(source)
const out = banner + body + footer
writeFileSync(join(here, '..', 'client', 'bundle.js'), out)
console.log(`built client/bundle.js (${Buffer.byteLength(out, 'utf8')} bytes)`)
