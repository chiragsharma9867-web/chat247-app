import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Polyfill process.env for standard components
const win = window as any;
if (!win.process) {
  win.process = { env: {} };
}
if (!win.process.env) {
  win.process.env = {};
}

// Enhance process.env with platform-injected values
if (win.aistudio) {
  const apiKey = win.aistudio.apiKey;
  if (apiKey) {
    win.process.env.API_KEY = win.process.env.API_KEY || apiKey;
    win.process.env.GEMINI_API_KEY = win.process.env.GEMINI_API_KEY || apiKey;
  }
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
