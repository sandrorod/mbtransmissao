/** Página de ver os replays (a mesma no site público e no link da rede Wi‑Fi do Estúdio). */
export const CSS: string;
export function pageHtml(options: { title: string; siteName: string; picker: boolean }): string;
export function pageScript(config: { mode: 'site' | 'estudio'; title: string; siteName: string }): string;
