/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' permite servir la app desde una subcarpeta (GitHub Pages: /Expense_tracker/).
export default defineConfig({
  base: './',
  plugins: [react()],
  server: {
    // Permite abrir el servidor de desarrollo desde GitHub Codespaces (ver docs/COMO-PROBAR.md).
    allowedHosts: ['.app.github.dev'],
  },
  test: {
    environment: 'node',
  },
})
