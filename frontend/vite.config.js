import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],

  test: {
    environment: 'jsdom',
    setupFiles: './src/test/setup.js',
    globals: true,
  },

  server: {
    port: 5173,

    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        configure: (proxy) => {
          proxy.on('error', (_err, _req, res) => {
            if (res && typeof res.writeHead === 'function' && !res.headersSent && !res.writableEnded) {
              res.writeHead(502, { 'Content-Type': 'application/json' })
              res.end(
                JSON.stringify({
                  detail:
                    'Cannot reach the FastAPI backend at http://127.0.0.1:8000. Make sure the backend server is running.',
                })
              )
            }
          })
        },
      },
    },
  },
})