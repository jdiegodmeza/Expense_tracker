import { useRegisterSW } from 'virtual:pwa-register/react';

/** Avisos del service worker: versión nueva disponible y app lista para usar sin conexión. */
export function PwaPrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, reg) {
      // Revisa si hay versión nueva cada hora mientras la app está abierta.
      if (reg) setInterval(() => { if (navigator.onLine) void reg.update(); }, 60 * 60 * 1000);
    },
  });

  if (!needRefresh && !offlineReady) return null;
  return (
    <div className="pwa-prompt" role="status">
      {needRefresh ? (
        <>
          <span>🆕 Hay una versión nueva de la app.</span>
          <button className="btn primary small" onClick={() => updateServiceWorker(true)}>Actualizar</button>
          <button className="link small" onClick={() => setNeedRefresh(false)}>Después</button>
        </>
      ) : (
        <>
          <span>✅ Lista para usar sin conexión.</span>
          <button className="link small" onClick={() => setOfflineReady(false)}>OK</button>
        </>
      )}
    </div>
  );
}
