import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    // Bez tego Vite na Windows nasłuchuje tylko na localhost (IPv6) i adres 127.0.0.1:5173 nie odpowiada
    host: '127.0.0.1',
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      '/nominatim': {
        target: 'https://nominatim.openstreetmap.org',
        changeOrigin: true,
        headers: { 'User-Agent': 'Gdziewypije/1.0 (PWr student project)' },
        rewrite: (path) => path.replace(/^\/nominatim/, ''),
      },
    },
  },
})
