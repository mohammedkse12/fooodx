import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig(({ command }) => ({
  plugins: [react(), tailwindcss()],
  // بعد البناء يقدّم Flask الملفات من هذا المسار
  base: command === 'build' ? '/static/react/' : '/',
  build: {
    outDir: '../app/static/react',
    emptyOutDir: true,
    rollupOptions: {
      // أسماء ثابتة حتى يشير إليها قالب Flask
      output: {
        entryFileNames: 'main.js',
        assetFileNames: '[name][extname]',
      },
    },
  },
  server: {
    open: '/app/', // يفتح المتصفح على الصفحة الصحيحة
    fs: { allow: ['..'] }, // للوصول إلى صور المشروع في البيانات التجريبية
    // صفحات Flask وواجهته البرمجية عند تشغيله على المنفذ 5000
    proxy: {
      '/api': 'http://localhost:5000',
      '/login': 'http://localhost:5000',
      '/logout': 'http://localhost:5000',
      '/merchant': 'http://localhost:5000',
    },
  },
}))
