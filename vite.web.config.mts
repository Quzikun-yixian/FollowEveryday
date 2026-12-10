// 纯浏览器构建（Web 演示版）：只打包渲染层，产物在 dist-web/
// 桌面端仍走 electron.vite.config.ts；这里给比赛评审一个无需安装即可打开的体验地址
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { resolve } from 'path'

export default defineConfig({
  root: 'src/renderer',
  // 相对路径：部署在任意子路径下都能打开
  base: './',
  plugins: [react()],
  build: {
    outDir: resolve('dist-web'),
    emptyOutDir: true,
    // 图片等资源全部内联，配合 scripts/inline-web.mjs 可合成单个 HTML 文件
    assetsInlineLimit: 8 * 1024 * 1024
  }
})
