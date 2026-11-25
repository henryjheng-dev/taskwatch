import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import vueDevTools from 'vite-plugin-vue-devtools';
import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [vue(), vueDevTools(), tailwindcss()],
  server: {
    proxy: {
      '/auth': {
        target: 'http://localhost:3000',
        // 欺騙後端。把請求的來源（Origin）偽裝成後端自己的網址，防止後端有些安全機制拒絕外部連線
        changeOrigin: true,
        // 如果後端是沒有 SSL 憑證的 http（不是 https），也請放行
        secure: false,
      },
    },
  },
});
