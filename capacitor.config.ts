import type { CapacitorConfig } from '@capacitor/cli';

// Configuración de la app Android (APK). Los archivos web compilados (dist/) van dentro del APK,
// así la app funciona sin conexión desde la primera vez.
const config: CapacitorConfig = {
  appId: 'io.github.jdiegodmeza.misfinanzas',
  appName: 'Mis Finanzas',
  webDir: 'dist',
  android: {
    // Sin barra de depuración ni contenido mixto: todo se sirve desde el propio APK.
    allowMixedContent: false,
  },
};

export default config;
