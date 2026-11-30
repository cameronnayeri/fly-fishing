import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// One self-contained HTML file in play/ that opens by double-clicking (SPEC 12).
export default defineConfig({
  base: './',
  plugins: [viteSingleFile()],
  build: { outDir: 'play', emptyOutDir: true, chunkSizeWarningLimit: 2000 },
  test: { include: ['tests/**/*.test.ts'] },
});
