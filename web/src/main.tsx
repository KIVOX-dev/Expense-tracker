import React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import './index.css';
import { initTheme } from './theme';
import { registerSW } from './reminders';
initTheme();
createRoot(document.getElementById('root')!).render(<React.StrictMode><BrowserRouter><App /></BrowserRouter></React.StrictMode>);

// Fade out the opening animation once the app has drawn. performance.now() counts from page start,
// so the intro shows for about 2.1s in total (its animation finishes at ~2s), or 0.6s with reduced motion.
requestAnimationFrame(() => {
  setTimeout(() => {
    const s = document.getElementById('splash'); if (!s) return;
    s.classList.add('hide'); setTimeout(() => s.remove(), 600);
  }, Math.max(0, (matchMedia('(prefers-reduced-motion: reduce)').matches ? 600 : 2100) - performance.now()));
});

// service worker: needed for reminder notifications
registerSW()?.catch(() => {});
