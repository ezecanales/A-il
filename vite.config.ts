import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'

export default defineConfig(({ mode }) => ({ plugins: [react(), ...(mode === 'preview-artifact' ? [viteSingleFile()] : [])], build: { outDir: mode === 'preview-artifact' ? 'dist-demo' : 'dist', chunkSizeWarningLimit: 900 } }))
