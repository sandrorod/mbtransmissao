/** Preenchido no build (electron.vite.config.ts): versão do package.json, número do build, commit e data. */
declare const __APP_INFO__: { version: string; build: number; commit: string; date: string };

export const APP_INFO = typeof __APP_INFO__ === 'undefined' ? { version: '0.0.0', build: 0, commit: '', date: '' } : __APP_INFO__;

/** "1.0.0 (build 3)" */
export const versionLabel = () => `${APP_INFO.version}${APP_INFO.build ? ` (build ${APP_INFO.build})` : ''}`;
