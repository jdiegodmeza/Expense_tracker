import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { isNative } from './native';
import { initInstallPrompt } from './pwa/install';
import { applyTheme, watchSystemTheme } from './theme/theme';

// Aplica el tema guardado (claro/oscuro/automático) antes de pintar.
applyTheme();
watchSystemTheme();

// Se registra antes de montar la app para no perder el evento de instalación.
if (!isNative) initInstallPrompt();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
