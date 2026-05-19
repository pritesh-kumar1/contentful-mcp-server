import { defineConfig } from 'tsup';

export default defineConfig({
  entry: ['src/index.ts', 'src/indexHttp.ts'],
  format: ['esm'],
  dts: false,
  sourcemap: true,
  clean: true,
  shims: true,
});
