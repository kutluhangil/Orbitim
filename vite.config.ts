import { fileURLToPath, URL } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? '/',
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  worker: {
    format: 'es'
  },
  build: {
    chunkSizeWarningLimit: 1500,
    rollupOptions: {
      onwarn(warning, warn) {
        // satellite.js v7 bundles optional Node WASM glue beside its pure-JS browser entry.
        if (warning.code === 'UNRESOLVED_IMPORT' || (warning.message && warning.message.includes('satellite.js/wasm-build'))) {
          return
        }
        warn(warning)
      },
      output: {
        // Split the three heavy, independently versioned libraries out of the
        // app bundle: they change far less often than the scene code, so a
        // rebuild does not invalidate two megabytes of cached vendor script.
        manualChunks(id: string) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('astronomy-engine')) return 'astronomy'
          if (id.includes('satellite.js')) return 'orbital'
          if (id.includes('three') || id.includes('@react-three') || id.includes('postprocessing')) return 'three'
          return undefined
        }
      }
    }
  }
})
