import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

/** `--mode slots` builds Sift with the made-up feature of `e2e/slots.spec.ts`, somewhere it can never be shipped from. */
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  resolve: {
    alias:
      mode === 'slots'
        ? [{ find: '../features', replacement: fileURLToPath(new URL('e2e/slots/features.ts', import.meta.url)) }]
        : [],
  },
  clearScreen: false,
  server: { port: 5199, strictPort: true },
  build: { target: 'safari26', outDir: mode === 'slots' ? 'node_modules/.cache/slots' : 'dist' },
}));
