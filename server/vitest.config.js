import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    env: { NODE_ENV: 'test', JWT_SECRET: 'test-secret-test-secret-test-secret-00' },
    testTimeout: 15_000,
    hookTimeout: 20_000,
  },
});
