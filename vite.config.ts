import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

export default defineConfig({
  plugins: [react(), nodePolyfills()],
  resolve: {
    dedupe: ['wagmi', '@wagmi/core', 'viem', '@tanstack/react-query'],
  },
  server: {
    port: 3000,
  },
  preview: {
    port: 4173,
  },
})
