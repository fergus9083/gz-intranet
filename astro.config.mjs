// @ts-check
import { defineConfig } from 'astro/config';

// 纯静态 MPA：nginx 直出，无常驻 Node / SSR。
// 产物零内联、零外链：样式一律输出成文件，小资源也不内联成 data URI。
export default defineConfig({
  output: 'static',
  build: {
    inlineStylesheets: 'never',
  },
  vite: {
    build: {
      assetsInlineLimit: 0,
      assetsDir: '_astro',
    },
  },
});
