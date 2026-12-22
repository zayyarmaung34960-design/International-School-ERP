import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import './index.css';

// Production Guardrail #8: Auto-recover from stale chunk hash after Netlify deploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  const reloadedKey = 'ise_chunk_reloaded';
  if (!sessionStorage.getItem(reloadedKey)) {
    sessionStorage.setItem(reloadedKey, '1');
    window.location.reload();
  }
});

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
