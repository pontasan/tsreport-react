import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    environment: 'jsdom',
    maxWorkers: 4,
    testTimeout: 30_000,
    globals: true,
    globalSetup: ['./tests/download-test-font.ts'],
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
    // Live server regression tests run only through `npm run test:live`.
    exclude: [...configDefaults.exclude, 'tests/live/**'],
  },
})
