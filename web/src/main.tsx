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
// so the splash shows for at least 1.3s in total (long enough to finish, short enough not to annoy).
requestAnimationFrame(() => {
  setTimeout(() => {
    const s = document.getElementById('splash'); if (!s) return;
    s.classList.add('hide'); setTimeout(() => s.remove(), 400);
  }, Math.max(0, 1300 - performance.now()));
});

// service worker: needed for reminder notifications
registerSW()?.catch(() => {});
