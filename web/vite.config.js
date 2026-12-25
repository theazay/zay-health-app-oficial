import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import pwa from './pwa.js'

/** `npm run build` → dist/ (o servidor entrega). `npm run dev` → :5186, com /api e /entrar indo para o
 *  servidor de desenvolvimento (:8850). O servidor só atende pelo endereço do config.json dele, por isso o
 *  proxy NÃO troca o Host: em desenvolvimento o endereço é http://localhost:5186. */
const servidor = 'http://127.0.0.1:8850'
export default defineConfig({
  plugins: [react(), pwa()],            // pwa.js monta o /sw.js: a casca (src/sw.js) mais a parte dos avisos
  publicDir: 'publico',                 // manifest e ícones da versão instalada: vão para a raiz do site, sem mudar de nome
  server: { port: 5186, strictPort: true, proxy: { '/api': servidor, '/entrar': servidor, '/hae': servidor } },
  build: { target: 'es2019', outDir: 'dist', emptyOutDir: true, assetsInlineLimit: 0 },
  test: { environment: 'node', include: ['teste/**/*.test.js'] },
})
