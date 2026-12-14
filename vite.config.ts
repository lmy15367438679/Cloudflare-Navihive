import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

import { cloudflare } from '@cloudflare/vite-plugin';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), cloudflare()],
  build: {
    // 缩短构建日志：跳过压缩后体积报告（仅影响 CI 输出，不影响产物）
    reportCompressedSize: false,
    // 仅提高告警阈值，不手写易产生 vendor-react <-> vendor-mui 循环依赖的 manualChunks；
    // 低频功能已通过 React.lazy 自动拆分独立 chunk。
    chunkSizeWarningLimit: 800,
  },
});
