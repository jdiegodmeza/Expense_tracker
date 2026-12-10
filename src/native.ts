import { Capacitor } from '@capacitor/core';

/** true cuando la app corre como APK de Android (Capacitor), false en el navegador o la PWA. */
export const isNative = Capacitor.isNativePlatform();
