import { defineConfig } from 'vite';

// GitHub Pages serves the demo from a repository subpath; dev stays at the root.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? '/character-forge/' : '/',
  build: { target: 'es2022', outDir: 'dist' },
}));
