import { defineConfig, configDefaults } from 'vitest/config'
import local from './vite.local.config'

export default defineConfig(async context => {
  const config = typeof local === 'function' ? await local(context) : local
  return {
    ...config,
    test: {
      globals: true,
      environment: 'jsdom',
      setupFiles: ['./app/test/setup.ts'],
      include: ['**/*.{test,spec}.{js,mjs,cjs,ts,mts,cts,jsx,tsx}'],
      exclude: [...configDefaults.exclude, '**/playwright-tests/**', '**/test-results/**', '**/playwright-report/**'],
      maxWorkers: 1,
    },
  }
})
