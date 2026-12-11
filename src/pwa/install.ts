/**
 * Instalación de la PWA y almacenamiento persistente.
 * Chrome lanza "beforeinstallprompt" cuando la app se puede instalar; se guarda el evento
 * para mostrar un botón "Instalar" propio en Ajustes.
 */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());

export function initInstallPrompt(): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // se muestra el botón propio en lugar del banner de Chrome
    deferred = e as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    notify();
    void requestPersistentStorage();
  });
}

export const canInstall = () => deferred !== null;

export function onInstallChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const ev = deferred;
  await ev.prompt();
  const { outcome } = await ev.userChoice;
  deferred = null;
  notify();
  return outcome === 'accepted';
}

/** iPhone o iPad (en iPadOS Safari se presenta como Mac, por eso se mira la pantalla táctil). */
export const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** ¿Se está usando como app instalada (pantalla completa, sin barra del navegador)? */
export const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches;

/**
 * Pide al navegador que no borre los datos de la app cuando falte espacio.
 * Chrome lo concede solo (sin preguntar) a las apps instaladas o muy usadas.
 */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  if (await navigator.storage.persisted()) return true;
  return navigator.storage.persist();
}

export async function isStoragePersisted(): Promise<boolean | null> {
  return navigator.storage?.persisted ? navigator.storage.persisted() : null;
}
