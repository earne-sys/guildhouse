import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
    // Each DB test file boots its own Postgres (PGlite); give it time.
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
