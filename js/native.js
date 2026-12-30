// Pont vers l'app iPhone (ios/). Dans un navigateur, isNative est faux et rien d'ici ne sert.
export const isNative = window.Capacitor?.isNativePlatform?.() === true;
const call = (method, options = {}) => window.Capacitor.nativePromise('FilmovieNative', method, options);

export const scanNative = async () => (await call('scan'))?.value || null;
export const shareNative = (name, content) => call('shareFile', { name, content });
