import { defineConfig } from 'vite';

// Relative asset paths, so the built folder works from any subpath or straight off disk.
export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
});
