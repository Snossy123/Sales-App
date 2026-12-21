import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const appDir = fileURLToPath(new URL('.', import.meta.url))

function readPackageVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(path.resolve(appDir, 'package.json'), 'utf8')) as {
      version?: string
    }
    return pkg.version && pkg.version !== '0.0.0' ? pkg.version : '2.1.0'
  } catch {
    return '2.1.0'
  }
}

function readGitSha(): string {
  try {
    return execSync('git rev-parse --short HEAD', { cwd: appDir, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim()
  } catch {
    return 'local'
  }
}

const appVersion = process.env.VITE_APP_VERSION || readPackageVersion()
const buildSha = process.env.VITE_BUILD_SHA || readGitSha()
const buildTime = process.env.VITE_BUILD_TIME || new Date().toISOString()

export default defineConfig({
  plugins: [react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(appVersion),
    __BUILD_SHA__: JSON.stringify(buildSha),
    __BUILD_TIME__: JSON.stringify(buildTime),
  },
  server: {
    fs: {
      allow: [appDir, path.resolve(appDir, '..')],
    },
    watch: {
      usePolling: true,
      interval: 500,
    },
    hmr: {
      clientPort: 5174,
    },
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:8100',
        changeOrigin: true,
      },
      '/storage': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:8100',
        changeOrigin: true,
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 5174,
    proxy: {
      '/api': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:8100',
        changeOrigin: true,
      },
      '/storage': {
        target: process.env.VITE_PROXY_TARGET || 'http://localhost:8100',
        changeOrigin: true,
      },
    },
  },
})
