import { defineConfig } from "vite"
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    // Pedidos do jogo para /api vão para o servidor Node (porta 3001)
    proxy: {
      '/api': 'http://localhost:3001', 
    },
  },
})