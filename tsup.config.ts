import { defineConfig } from 'tsup'

export default defineConfig({
  entry: ['src/index.ts'],
  format: ['esm', 'cjs'],
  minify: true,
  sourcemap: true,
  clean: true,
  // Keep the client directive at the top of the bundle so Next.js App Router
  // treats every exported component and hook as a client module.
  banner: { js: "'use client';" },
})
