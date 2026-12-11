// 把 dist-web 里的 JS / CSS 内联进 index.html，产出一个双击即可打开的单文件
// 用途：比赛允许"直接上传到社区的交互式 HTML 文件"，也是公开链接失效时的兜底
// 同一份文件会再存一份到 deploy-web/index.html，作为一键部署（IGA Pages）的站点根
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const dir = resolve('dist-web')
const htmlPath = resolve(dir, 'index.html')
const outFile = resolve(dir, '每日迹-Web演示版.html')

if (!existsSync(htmlPath)) {
  console.error('[inline-web] 找不到 dist-web/index.html，请先执行 vite build -c vite.web.config.mts')
  process.exit(1)
}

let html = readFileSync(htmlPath, 'utf8')
const read = (file) => readFileSync(resolve(dir, file), 'utf8').replace(/<\/(script|style)/gi, '<\\/$1')

html = html.replace(
  /<script type="module"[^>]*src="\.\/([^"]+)"[^>]*><\/script>/,
  (_m, file) => `<script type="module">\n${read(file)}\n</script>`
)
html = html.replace(
  /<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/,
  (_m, file) => `<style>\n${read(file)}\n</style>`
)

if (/\.(\/|")assets\//.test(html) || html.includes('./assets/')) {
  console.error('[inline-web] 仍有资源未内联，请检查 vite.web.config.ts 的 assetsInlineLimit')
  process.exit(1)
}

writeFileSync(outFile, html, 'utf8')
console.log(`[inline-web] 已生成单文件：${outFile}（${(Buffer.byteLength(html) / 1024).toFixed(0)} KB）`)

const deployDir = resolve('deploy-web')
mkdirSync(deployDir, { recursive: true })
writeFileSync(resolve(deployDir, 'index.html'), html, 'utf8')
console.log(`[inline-web] 已更新部署目录：${deployDir}`)
