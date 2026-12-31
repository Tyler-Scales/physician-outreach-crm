import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base so the build works wherever the runtime serves it from.
// Port 3000 matches the Copilot Managed Runtime CLI default (--local-app-url).
export default defineConfig({
  base: './',
  plugins: [react()],
  server: { port: 3000, strictPort: true },
  build: { outDir: 'dist' },
});
