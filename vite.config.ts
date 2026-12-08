/// <reference types="vitest/config" />
import basicSsl from '@vitejs/plugin-basic-ssl'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig(({ mode }) => ({
  // base './' permite servir la app desde una subcarpeta (GitHub Pages: /Expense_tracker/).
  base: './',
  // basicSsl crea un certificado autofirmado para servir por HTTPS en la red local:
  // el celular necesita un "contexto seguro" para crypto.randomUUID, el Service Worker y la PWA.
  // `npm run dev:http` (mode http) sirve sin HTTPS, para usar con la excepción de chrome://flags.
  plugins: [react(), ...(mode === 'http' ? [] : [basicSsl()])],
  server: {
    host: true, // escuchar en la red local (https://192.168.x.x:5173), no solo en localhost
    // Permite abrir el servidor de desarrollo desde GitHub Codespaces (ver docs/COMO-PROBAR.md).
    allowedHosts: ['.app.github.dev'],
  },
  preview: {
    host: true, // `npm run preview` también se abre desde el celular por HTTPS
  },
  test: {
    environment: 'node',
  },
}))
