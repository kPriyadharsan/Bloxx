import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'vendor-three',
              test: /[\\/]node_modules[\\/]three[\\/]/,
              priority: 30,
            },
            {
              name: 'vendor-r3f',
              test: /[\\/]node_modules[\\/](@react-three|three-stdlib|troika-|maath|detect-gpu|zustand|its-fine|suspend-react|camera-controls|react-reconciler)[\\/]/,
              priority: 25,
            },
            {
              name: 'vendor-react',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
              priority: 20,
            },
            {
              name: 'vendor-gsap',
              test: /[\\/]node_modules[\\/]gsap[\\/]/,
              priority: 15,
            },
          ],
        },
      },
    },
  },
})
