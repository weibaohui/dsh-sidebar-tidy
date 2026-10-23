'use strict'

/**
 * dsh-sidebar-tidy — Host half（零逻辑薄壳）
 *
 * 纯客户端插件：全部行为发生在 web 客户端 bundle 里（侧栏 DOM 收纳 +
 * 设置页 section），无服务面、无存储域、无注入。宿主半体只是让
 * composition 里有这一行（cordis.patch.yml 的 insert），web 外壳按包名
 * 关联加载 client/bundle.js——客户端注册 id 必须等于包名，否则客户端
 * 半体静默失联。
 */

module.exports = {
  name: '@weibaohui/dsh-sidebar-tidy',
  apply() {},
}
