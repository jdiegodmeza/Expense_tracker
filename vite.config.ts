/// <reference types="vitest/config" />
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'
import { CSP_META } from './security/csp.ts'

// https://vite.dev/config/
export default defineConfig(({ mode }) => ({
  // Rutas relativas: la app funciona en GitHub Pages (/Expense_tracker/), en un servidor propio o en Codespaces.
  base: './',
  define: {
    __APP_VERSION__: JSON.stringify(
      `${JSON.parse(readFileSync('package.json', 'utf8')).version} · ${new Date().toISOString().slice(0, 10)}`,
    ),
  },
  plugins: [
    react(),
    // CSP solo en el build: en desarrollo Vite inyecta estilos y scripts en línea para recargar al instante.
    {
      name: 'csp-meta',
      apply: 'build',
      transformIndexHtml: () => [
        { tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: CSP_META }, injectTo: 'head-prepend' },
        { tag: 'meta', attrs: { name: 'referrer', content: 'no-referrer' }, injectTo: 'head-prepend' },
      ],
    },
    // HTTPS con certificado de prueba para abrirla desde el celular en la red local.
    // `npm run dev:http` (modo "http") lo desactiva.
    ...(mode === 'http' ? [] : [basicSsl()]),
    VitePWA({
      // Avisa cuando hay una versión nueva en lugar de recargar sola (no interrumpe un registro a medias).
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Mis Finanzas',
        short_name: 'Finanzas',
        description: 'Control personal de gastos, ingresos y ahorro en soles. Tus datos se guardan solo en tu dispositivo.',
        lang: 'es-PE',
        start_url: './',
        scope: './',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#1d4ed8',
        background_color: '#f3f5f7',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // La app (HTML, JS, CSS, íconos) queda guardada desde la primera visita.
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest}'],
        // Los archivos del OCR (~11 MB en total) no se guardan todos de entrada: cada celular solo
        // usa una variante del núcleo. Se guardan la primera vez que se usan (regla de abajo).
        globIgnores: ['ocr/**'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/ocr/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'ocr-assets',
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true,
    // Permite abrir la app desde la dirección pública de GitHub Codespaces.
    allowedHosts: ['.app.github.dev'],
  },
  preview: { host: true },
  test: {
    environment: 'node',
  },
}))
