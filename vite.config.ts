import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // Served from the portfolio site at portfolio.iesepulveda.com/cinemundo/
  base: '/cinemundo/',
})
