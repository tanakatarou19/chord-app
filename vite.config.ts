import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

// https://vite.dev/config/
export default defineConfig({
  base: '/chord-app/',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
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
        globIgnores: ['**/*.wasm', '**/models/**'],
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
