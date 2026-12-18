import './utils/install'; // first, to catch the browser's one-time install prompt
import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
import App from './App';
import { applySettings } from './utils/settings';

applySettings(); // text size, before the first paint

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
