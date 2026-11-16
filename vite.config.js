import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

/**
 * Zay Health — a interface (React + Vite), servida pelo próprio receptor (servidor.py, 8810).
 *
 *  - `npm run build` → dist/ (index.html + assets/*): é o que o servidor.py serve em "/"
 *    (o painel do receptor fica em /painel). Não vai para o git.
 *  - `npm run dev`   → Vite em :5184 com proxy de /api para o receptor (:8810), hot-reload
 *    sobre os dados reais (a interface só LÊ; o que ela grava são as marcas do alerta, a IA
 *    e o "iniciar com o Windows" — todos pelas rotas locais do receptor).
 * O laboratório de UI é outro Vite (worktree ../zay-health-ui-lab, porta 5183).
 */
export default defineConfig(({ mode }) => ({
  plugins: [react()],
  publicDir: false,
  server: {
    port: 5184,
    strictPort: true,
    // `--mode sandbox`: o servidor de teste (teste/servidor_sandbox.py, 8820) sobre uma CÓPIA da base
    proxy: { '/api': { target: `http://127.0.0.1:${mode === 'sandbox' ? 8820 : 8810}`, changeOrigin: true } },
  },
  build: {
    target: 'es2019',
    outDir: 'dist',
    emptyOutDir: true,
    assetsInlineLimit: 0,          // fonte e ícone viram arquivo em /assets (CSP sem data: para script)
  },
  test: {
    environment: 'node',
    include: ['teste/**/*.test.js'],
  },
}))
