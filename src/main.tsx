import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { cssVariables } from './theme/tokens';
import './index.css';
import App from './App.tsx';

// 注入设计令牌作为CSS变量（单一事实来源）
const style = document.createElement('style');
style.id = 'design-tokens';
style.textContent = cssVariables;
document.head.prepend(style);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // SW 注册失败不影响主应用运行
    });
  });
}
