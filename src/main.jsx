import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import './styles/bootstrap-theme.css';
import './styles/tabler-icons.css';
import './styles/sidebar.css';
import './styles/rich-text-editor.css';
import App from './App.jsx';

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>
);
