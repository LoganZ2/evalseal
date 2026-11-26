import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import wasm from 'vite-plugin-wasm';

export default defineConfig({
  base: './',
  plugins: [react(), wasm()],
  optimizeDeps: {
    exclude: ['@midnightntwrk/onchain-runtime-v4', '@midnight-ntwrk/compact-runtime'],
  },
  build: {
    target: 'esnext',
    outDir: 'dist',
    sourcemap: false,
  },
});

