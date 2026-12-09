import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    name: '@pixuli/ext-notes',
    environment: 'jsdom',
    include: ['__tests__/**/*.test.ts'],
  },
});
