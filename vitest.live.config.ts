import { defineConfig } from 'vitest/config'

// Configuration for `npm run test:live`: regression tests against a running
// tsreport-editor API server with seeded sample data. See tests/live/.
export default defineConfig({
  test: {
    environment: 'jsdom',
    maxWorkers: 4,
    globals: true,
    setupFiles: ['./tests/setup.ts', './tests/live/setup.ts'],
    include: ['tests/live/**/*.test.ts', 'tests/live/**/*.test.tsx'],
    // Live runs fetch and parse real font binaries (megabytes per family).
    testTimeout: 120000,
    hookTimeout: 30000,
  },
})
