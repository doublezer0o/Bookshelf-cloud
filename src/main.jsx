import React from 'react';
import { createRoot } from 'react-dom/client';
import './style.css';

function App() {
  return (
    <div className="app">
      <h1>📚 Bookshelf</h1>
      <p>বইয়ের পাতায়, নিজের জগতে</p>
      <p>আপনার ব্যক্তিগত ডিজিটাল বইয়ের সংগ্রহ</p>
    </div>
  );
}

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
