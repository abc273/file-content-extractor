import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'
import { resolve } from 'node:path'

export default defineConfig(({ mode }) => {
  if (mode === 'lib') {
    return {
      plugins: [vue()],
      build: {
        lib: {
          entry: resolve(__dirname, 'src/index.ts'),
          name: 'FileContentExtractor',
          fileName: (format) =>
            format === 'es' ? 'file-content-extractor.js' : `file-content-extractor.${format}`,
          formats: ['es', 'cjs', 'umd'],
        },
        rollupOptions: {
          // 把重依赖外置，使用方自行安装
          external: [
            'vue',
            'mammoth',
            'marked',
            'pdfjs-dist',
            'tesseract.js',
            'xlsx',
          ],
          output: {
            globals: {
              vue: 'Vue',
              mammoth: 'mammoth',
              marked: 'marked',
              'pdfjs-dist': 'pdfjsLib',
              'tesseract.js': 'Tesseract',
              xlsx: 'XLSX',
            },
          },
        },
      },
    }
  }

  // 默认 dev/demo 模式
  return {
    plugins: [vue()],
    server: {
      port: 5174,
      open: '/demo/',
    },
    optimizeDeps: {
      exclude: ['tesseract.js'],
    },
  }
})
