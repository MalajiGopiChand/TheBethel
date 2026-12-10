import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Stable vendor chunks for libraries every portal needs at startup. Page-only
// libraries (recharts, jspdf, html2canvas) are left to Rollup so they stay lazy.
// These chunks: they change rarely, so returning visitors keep them cached
// across app deploys, and the first paint no longer waits on one 1 MB bundle.
const vendorChunks = [
  // React, the router, MUI, Emotion and the small helpers they share import each
  // other in cycles, so they must share one chunk or module init order breaks.
  ['vendor-ui', ['react', 'react-dom', 'react-router', 'react-router-dom', 'scheduler', '@remix-run', 'react-is', 'clsx', 'prop-types', 'use-sync-external-store', 'hoist-non-react-statics', '@babel/runtime', 'stylis', '@mui', '@emotion', '@popperjs', 'react-transition-group']],
  ['vendor-firebase', ['firebase', '@firebase']],
  ['vendor-dates', ['date-fns']],
]

const chunkFor = id => {
  if (!id.includes('node_modules')) return undefined
  const path = id.split('node_modules/').pop()
  const match = vendorChunks.find(([, packages]) => packages.some(name => path.startsWith(name.endsWith('-') ? name : `${name}/`) || path === name))
  return match?.[0]
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
  },
  publicDir: 'public',
  build: {
    rollupOptions: {
      output: { manualChunks: chunkFor },
    },
  },
})
