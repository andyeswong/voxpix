import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

const engine = (p: string) => fileURLToPath(new URL(`./node_modules/voxpix-engine/${p}`, import.meta.url));
export default defineConfig({
  resolve: {
    alias: {
      '@voxpix': engine('src'),
      '@core': engine('src/core'),
      'pxl-core': engine('vendor/pxl/src/core/index.ts'),
    },
  },
  test: { include: ['test/**/*.test.ts'] },
});
