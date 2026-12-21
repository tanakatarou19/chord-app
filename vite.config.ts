import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'

// 版の目印：公開のたびに変わる（GitHubの版番号の先頭7文字と、作った日時）
function gitCommit(): string {
  const fromEnv = process.env.GITHUB_SHA
  if (fromEnv) return fromEnv.slice(0, 7)
  try {
    return execSync('git rev-parse --short=7 HEAD').toString().trim()
  } catch {
    return 'dev'
  }
}
const COMMIT = gitCommit()
const BUILT_AT = new Date().toISOString()


// https://vite.dev/config/
export default defineConfig({
  base: '/chord-app/',
  define: {
    __APP_COMMIT__: JSON.stringify(COMMIT),
    __APP_BUILT_AT__: JSON.stringify(BUILT_AT),
  },
  plugins: [
    react(),
    {
      // 最新の版を調べるための小さなファイル（version.json）を、公開物に入れる
      name: 'emit-version-json',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ commit: COMMIT, builtAt: BUILT_AT }) })
      },
    },
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false, // 登録は src/pwa/updater.ts で行う
      manifest: {
        name: 'コード譜アプリ',
        short_name: 'コード譜',
        description: '弾き語り用コード譜の作成・編集アプリ',
        lang: 'ja',
        display: 'standalone',
        background_color: '#26325c',
        theme_color: '#26325c',
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // 大きなAI関連ファイルは、最初から保存せず、使うときに保存する（下の runtimeCaching）
        globIgnores: ['**/*.wasm', '**/models/**', '**/version.json'],
        runtimeCaching: [
          {
            // AIの部品（.wasm）とAIモデル（.onnx）は、初回の読み込み後に端末へ保存して、オフラインでも使えるようにする
            urlPattern: ({ url }) => /\.(wasm|onnx)$/.test(url.pathname),
            handler: 'CacheFirst',
            options: {
              cacheName: 'ai-assets',
              cacheableResponse: { statuses: [200] },
            },
          },
        ],
      },
    }),
  ],
})
