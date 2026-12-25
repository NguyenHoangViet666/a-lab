import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// Gói tất cả vào một file HTML: mở thẳng từ ổ đĩa hoặc đặt lên máy chủ tĩnh nào cũng chạy.
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { target: 'es2022', assetsInlineLimit: 1e8 },
})
