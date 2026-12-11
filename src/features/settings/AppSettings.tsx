import { useEffect, useState } from 'react';
import { PageHeader } from '../../components/ui';
import { useOcrPrep } from '../../ocr/useOcrPrep';
import {
  canInstall, isIOS, isStandalone, isStoragePersisted, onInstallChange, promptInstall, requestPersistentStorage,
} from '../../pwa/install';
import { isNative } from '../../native';
import { BackLink } from './BackLink';

/** Ajustes › App: instalar, uso sin conexión y almacenamiento. */
export function AppSettings() {
  const [installable, setInstallable] = useState(canInstall());
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const { ocr, prepare } = useOcrPrep();
  const standalone = isStandalone();

  useEffect(() => onInstallChange(() => setInstallable(canInstall())), []);
  useEffect(() => { void isStoragePersisted().then(setPersisted); }, []);

  if (isNative) return <NativeAppInfo />;

  return (
    <div className="page">
      <BackLink />
      <PageHeader title="App" />

      <section className="card form">
        <h3>Instalar en el celular</h3>
        {standalone ? (
          <p>Estás usando la app instalada.</p>
        ) : installable ? (
          <>
            <p className="muted small">Agrega la app a tu pantalla de inicio: se abre a pantalla completa y funciona sin conexión.</p>
            <button className="btn primary block" onClick={() => void promptInstall()}>Instalar app</button>
          </>
        ) : (
          isIOS() ? (
            <p className="muted small">
              En iPhone: toca <b>Compartir</b> (el cuadrado con la flecha) › <b>Agregar a inicio</b>. Funciona en Safari y, desde iOS 16.4,
              también en Chrome y otros navegadores. <b>Hazlo antes de registrar datos:</b> en iPhone la app instalada guarda sus datos
              aparte de Safari, así que lo que registres en Safari no aparece en la app instalada (usa un respaldo para pasarlos).
            </p>
          ) : (
            <p className="muted small">
              En Chrome de Android: menú <b>⋮</b> › <b>Agregar a la pantalla principal</b> (o <b>Instalar app</b>).
              La instalación solo está disponible cuando la app se abre por HTTPS (por ejemplo desde GitHub Pages o tu servidor con Tailscale).
            </p>
          )
        )}
      </section>

      <section className="card form">
        <h3>Lectura de fotos sin conexión</h3>
        <p className="muted small">
          El motor de lectura (~5 MB) se descarga la primera vez que lees una foto. Si prefieres dejarlo listo ahora
          (por ejemplo con Wi-Fi), toca el botón.
        </p>
        <button className="btn ghost block" disabled={ocr.state === 'busy'} onClick={prepare}>
          {ocr.state === 'busy' ? 'Descargando…' : 'Preparar lectura de fotos'}
        </button>
        {ocr.text && <p className={ocr.state === 'error' ? 'error' : 'muted small'}>{ocr.text}</p>}
      </section>

      <section className="card form">
        <h3>Almacenamiento</h3>
        <p className="muted small">
          Tus datos se guardan solo en este navegador. {persisted
            ? 'El navegador los protege: no los borrará aunque falte espacio.'
            : 'Pide al navegador que no los borre cuando falte espacio (Chrome lo concede a las apps instaladas).'}
        </p>
        {persisted === false && (
          <button className="btn ghost block" onClick={async () => setPersisted(await requestPersistentStorage())}>
            Proteger mis datos
          </button>
        )}
        <p className="muted small">Aun así, haz respaldos: si borras los datos de Chrome o desinstalas la app, se pierden.</p>
      </section>

      <p className="muted small center">Versión {__APP_VERSION__}</p>
    </div>
  );
}

/** Ajustes › App dentro del APK: no hay nada que instalar ni descargar. */
function NativeAppInfo() {
  return (
    <div className="page">
      <BackLink />
      <PageHeader title="App" />
      <section className="card">
        <p>Estás usando la app de Android (APK).</p>
        <p className="muted small">
          Todo viene incluido: la app y la lectura de fotos funcionan sin conexión desde el primer día.
          Tus datos se guardan solo dentro de esta app.
        </p>
      </section>
      <section className="card">
        <h3>Actualizar</h3>
        <p className="muted small">
          Las versiones nuevas no se instalan solas. Descarga el APK más reciente desde la página
          <b> Releases</b> del repositorio en GitHub e instálalo encima de este: tus datos se conservan.
        </p>
        <p className="muted small">Si desinstalas la app, sus datos se borran: haz un respaldo antes.</p>
      </section>
      <p className="muted small center">Versión {__APP_VERSION__}</p>
    </div>
  );
}
