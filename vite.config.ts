import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  // pdfjs-dist ships a worker that Vite needs to leave alone during dep optimization.
  optimizeDeps: {
    exclude: ['pdfjs-dist'],
  },
  build: {
    // Only Schedule B data belongs in public. The blank PDFs are test inputs.
    chunkSizeWarningLimit: 1200,
  },
})
