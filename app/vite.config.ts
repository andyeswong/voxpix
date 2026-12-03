import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { fileURLToPath } from 'node:url';

// El motor (voxpix-engine) es una dependencia: @voxpix -> su src, y lo que usa del editor (@core, pxl-core) de ahí
const engine = (p: string) => fileURLToPath(new URL(`../node_modules/voxpix-engine/${p}`, import.meta.url));
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: './',
  plugins: [vue()],
  resolve: {
    alias: {
      '@voxpix': engine('src'),
      '@core': engine('src/core'),
      'pxl-core': engine('vendor/pxl/src/core/index.ts'),
    },
  },
  // The engine is TypeScript source inside node_modules: the dependency scan would read it as JavaScript and crash
  // the dev server, so no discovery; only vue is pre-bundled
  optimizeDeps: { noDiscovery: true, include: ['vue'] },
  server: { host: '0.0.0.0', port: 5190, fs: { allow: ['..', fileURLToPath(new URL('../node_modules/voxpix-engine', import.meta.url))] } },
  build: {
    outDir: 'dist', emptyOutDir: true,
    rollupOptions: { input: { main: fileURLToPath(new URL('./index.html', import.meta.url)) } },
  },
});
