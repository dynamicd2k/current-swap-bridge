import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { nodePolyfills } from 'vite-plugin-node-polyfills'

/** Bake absolute OG/canonical URLs when VITE_APP_URL is set; otherwise use site-relative paths. */
function htmlAppUrl(appUrl: string) {
  const origin = appUrl.replace(/\/$/, '')
  return {
    name: 'html-app-url',
    transformIndexHtml(html: string) {
      if (origin) {
        return html.replaceAll('__APP_URL__', origin)
      }
      return html
        .replaceAll('href="__APP_URL__/"', 'href="/"')
        .replaceAll('content="__APP_URL__/"', 'content="/"')
        .replaceAll('content="__APP_URL__/og.svg"', 'content="/og.svg"')
    },
  }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react(), nodePolyfills(), htmlAppUrl(env.VITE_APP_URL ?? '')],
    resolve: {
      dedupe: ['wagmi', '@wagmi/core', 'viem', '@tanstack/react-query'],
    },
    server: {
      port: 3000,
    },
    preview: {
      port: 4173,
    },
    build: {
      chunkSizeWarningLimit: 2800,
    },
  }
})
