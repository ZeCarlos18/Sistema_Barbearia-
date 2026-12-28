import process from 'node:process';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const envPrefix = ['VITE_', 'REACT_APP_'];

export default defineConfig(({ mode }) => ({
  plugins: [react()],
  // REACT_APP_ continua aceito para o painel da Vercel não precisar mudar junto com o deploy.
  envPrefix,
  server: {
    port: 3000,
    strictPort: true,
    // Faz no computador o que o vercel.json faz no ar quando a sessão usa cookie (C-08).
    proxy: {
      '/api': {
        target: loadEnv(mode, process.cwd(), envPrefix).VITE_API_BASE_URL || 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'build',
    sourcemap: false,
  },
  test: {
    environment: 'jsdom',
    setupFiles: './src/setupTests.js',
    css: { modules: { classNameStrategy: 'non-scoped' } },
  },
}));
