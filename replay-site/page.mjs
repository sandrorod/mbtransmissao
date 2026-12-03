// Página de ver os replays: a MESMA para o site público (replay-site/server.mjs) e para o link da rede Wi‑Fi
// servido pelo Estúdio (electron/services/replayGallery.ts). Sem dependências e sem script dentro do HTML
// (a política de segurança das duas só aceita o app.js).
//
// mode 'site'    → lista em /drive?p=<transmissão>, transmissões em /projetos; vídeo que falha vira o player do Drive.
// mode 'estudio' → tudo relativo ao link secreto; /drive (pasta no Drive) ou /lista (replays deste computador);
//                  avisos na hora por /eventos.

const ICON = {
  logo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 2v20M2 12h20M5.2 4.8c3.6 3.9 3.6 10.5 0 14.4M18.8 4.8c-3.6 3.9-3.6 10.5 0 14.4"/></svg>',
};

export const CSS = `
  :root {
    color-scheme: dark;
    --bg: #09090b; --surface: #131316; --surface-2: #1a1a1f; --line: rgba(255,255,255,.07); --line-2: rgba(255,255,255,.12);
    --text: #f4f4f5; --muted: #a1a1aa; --faint: #71717a; --accent: #f5a524; --accent-ink: #1a1203; --radius: 16px;
  }
  * { box-sizing: border-box; }
  html { -webkit-text-size-adjust: 100%; }
  body { margin: 0; min-height: 100vh; background: radial-gradient(1200px 500px at 50% -200px, rgba(245,165,36,.10), transparent 70%), var(--bg); color: var(--text);
    font: 15px/1.5 -apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", Inter, Roboto, sans-serif; -webkit-font-smoothing: antialiased; }
  button, input, select { font: inherit; color: inherit; }
  svg { display: block; }

  .top { position: sticky; top: 0; z-index: 10; background: rgba(9,9,11,.72); backdrop-filter: saturate(160%) blur(16px); -webkit-backdrop-filter: saturate(160%) blur(16px); border-bottom: 1px solid var(--line); }
  .top-in { max-width: 1240px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  .brand { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1 1 260px; }
  .mark { flex: none; width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; background: linear-gradient(140deg, #ffbf47, #f08c00); color: var(--accent-ink); box-shadow: 0 6px 20px rgba(245,165,36,.25); }
  .mark svg { width: 20px; height: 20px; }
  .brand-text { min-width: 0; }
  .brand h1 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -.01em; }
  .brand p { margin: 0; color: var(--muted); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tools { display: flex; gap: 8px; flex: 1 1 320px; justify-content: flex-end; min-width: 0; }
  .search { position: relative; flex: 1 1 220px; max-width: 320px; }
  .search svg { position: absolute; left: 12px; top: 50%; width: 16px; height: 16px; transform: translateY(-50%); color: var(--faint); pointer-events: none; }
  .search input { width: 100%; height: 40px; padding: 0 14px 0 36px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); outline: none; transition: border-color .15s, background .15s; }
  .search input:focus { border-color: rgba(245,165,36,.55); background: var(--surface-2); }
  .search input::placeholder { color: var(--faint); }
  .picker { height: 40px; max-width: 240px; padding: 0 34px 0 12px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23a1a1aa' stroke-width='2.5'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E") no-repeat right 12px center; appearance: none; -webkit-appearance: none; outline: none; cursor: pointer; }
  .picker[hidden] { display: none; }
  .all-link { flex: none; height: 40px; padding: 0 14px; display: inline-flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--muted); font-size: 14px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: all .15s; }
  .all-link:hover { color: var(--text); border-color: var(--line-2); }
  .all-link svg { width: 16px; height: 16px; }

  main { max-width: 1240px; margin: 0 auto; padding: 22px 20px 64px; }
  .source { margin: 0 0 14px; color: var(--faint); font-size: 12.5px; }
  .source:empty { display: none; }

  .chips { display: flex; gap: 8px; overflow-x: auto; padding: 2px 0 18px; scrollbar-width: none; }
  .chips::-webkit-scrollbar { display: none; }
  .chips:empty { display: none; }
  .chip { flex: none; height: 34px; padding: 0 14px; display: inline-flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--muted); font-size: 13.5px; font-weight: 600; cursor: pointer; transition: all .15s; }
  .chip:hover { color: var(--text); border-color: var(--line-2); }
  .chip span { color: var(--faint); font-weight: 500; font-variant-numeric: tabular-nums; }
  .chip[aria-pressed="true"] { background: var(--text); border-color: var(--text); color: #09090b; }
  .chip[aria-pressed="true"] span { color: #52525b; }

  .section-title { margin: 6px 0 14px; font-size: 13px; font-weight: 600; color: var(--muted); letter-spacing: .02em; text-transform: uppercase; }
  .section-title:empty { display: none; }

  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 290px), 1fr)); gap: 22px 18px; }
  .clip { min-width: 0; }
  .clip[data-novo="1"] .thumb { animation: chegou 2.4s ease-out; }
  @keyframes chegou { from { box-shadow: 0 0 0 3px var(--accent); } to { box-shadow: 0 0 0 0 transparent; } }

  .thumb { position: relative; aspect-ratio: 16 / 9; border-radius: var(--radius); overflow: hidden; background: #000; box-shadow: 0 0 0 1px var(--line), 0 10px 30px rgba(0,0,0,.35); }
  .thumb video, .thumb iframe { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; border: 0; background: #000; }
  .thumb img.poster { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: #000; }
  .thumb.playing img.poster { display: none; }
  .thumb.playing video { object-fit: contain; }
  .play { position: absolute; inset: 0; display: grid; place-items: center; border: 0; padding: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 45%, rgba(0,0,0,.55)); cursor: pointer; transition: background .2s; }
  .play i { width: 56px; height: 56px; border-radius: 50%; display: grid; place-items: center; background: rgba(255,255,255,.16); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px); box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); transition: transform .2s, background .2s; }
  .play i svg { width: 22px; height: 22px; margin-left: 3px; color: #fff; }
  .play:hover i, .play:focus-visible i { transform: scale(1.08); background: var(--accent); }
  .play:hover i svg, .play:focus-visible i svg { color: var(--accent-ink); }
  .thumb.playing .play, .thumb.playing .tag { display: none; }
  .tag { position: absolute; z-index: 1; padding: 3px 8px; border-radius: 8px; font-size: 11.5px; font-weight: 700; pointer-events: none; font-variant-numeric: tabular-nums; }
  .tag-dur { right: 10px; bottom: 10px; background: rgba(0,0,0,.7); color: #fff; }
  .tag-new { left: 10px; top: 10px; background: var(--accent); color: var(--accent-ink); letter-spacing: .04em; font-size: 10.5px; }

  .info { display: flex; align-items: flex-start; gap: 10px; padding: 12px 2px 0; }
  .text { flex: 1; min-width: 0; }
  .name { margin: 0; font-size: 15px; font-weight: 650; line-height: 1.35; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .meta { margin: 3px 0 0; color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
  .note { margin: 6px 0 0; color: #d4d4d8; font-size: 13px; overflow-wrap: anywhere; }
  .actions { display: flex; gap: 4px; flex: none; }
  .icon-btn { width: 36px; height: 36px; display: grid; place-items: center; border: 0; border-radius: 10px; background: transparent; color: var(--muted); cursor: pointer; text-decoration: none; transition: background .15s, color .15s; }
  .icon-btn svg { width: 18px; height: 18px; }
  .icon-btn:hover, .icon-btn:focus-visible { background: var(--surface-2); color: var(--text); }

  .hero { display: grid; grid-template-columns: minmax(0, 1.7fr) minmax(260px, 1fr); gap: 26px; align-items: center; margin: 0 0 34px; padding: 16px; border: 1px solid var(--line); border-radius: calc(var(--radius) + 8px); background: linear-gradient(160deg, var(--surface-2), var(--surface)); }
  .hero:empty { display: none; }
  .hero .clip { display: contents; }
  .hero .thumb { box-shadow: 0 0 0 1px var(--line), 0 20px 50px rgba(0,0,0,.5); }
  .hero .play i { width: 72px; height: 72px; }
  .hero .play i svg { width: 28px; height: 28px; }
  .hero .info { flex-direction: column; gap: 14px; padding: 4px 8px; }
  .eyebrow { display: none; }
  .hero .eyebrow { display: inline-flex; align-items: center; gap: 8px; color: var(--accent); font-size: 12px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; }
  .hero .eyebrow::before { content: ""; width: 8px; height: 8px; border-radius: 50%; background: var(--accent); box-shadow: 0 0 0 4px rgba(245,165,36,.18); }
  .hero .name { font-size: clamp(20px, 2.4vw, 28px); line-height: 1.2; letter-spacing: -.02em; -webkit-line-clamp: 3; }
  .hero .meta { font-size: 14px; }
  .hero .actions { gap: 8px; }
  .hero .icon-btn { width: auto; height: 40px; padding: 0 16px; gap: 8px; display: inline-flex; align-items: center; border-radius: 12px; background: var(--surface-2); color: var(--text); font-size: 14px; font-weight: 600; box-shadow: inset 0 0 0 1px var(--line-2); }
  .hero .icon-btn:first-child { background: var(--accent); color: var(--accent-ink); box-shadow: none; }
  .hero .icon-btn:first-child:hover { filter: brightness(1.08); }
  .hero .icon-btn .lbl { display: inline; }
  .icon-btn .lbl { display: none; }

  .state { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 70px 16px; text-align: center; color: var(--muted); }
  .state svg { width: 44px; height: 44px; color: var(--faint); }
  .state strong { color: var(--text); font-size: 17px; }
  .state.error strong { color: #fca5a5; }
  .skeleton .thumb { background: linear-gradient(90deg, var(--surface) 0%, var(--surface-2) 50%, var(--surface) 100%); background-size: 200% 100%; animation: brilho 1.4s infinite linear; }
  .skeleton .bar { height: 12px; margin-top: 12px; border-radius: 6px; background: var(--surface); width: 70%; }
  .skeleton .bar + .bar { width: 40%; margin-top: 8px; }
  @keyframes brilho { from { background-position: 200% 0; } to { background-position: -200% 0; } }

  .toast { position: fixed; left: 50%; bottom: 24px; z-index: 20; transform: translate(-50%, 20px); padding: 10px 16px; border-radius: 12px; background: var(--text); color: #09090b; font-size: 14px; font-weight: 600; opacity: 0; pointer-events: none; transition: all .25s; box-shadow: 0 10px 30px rgba(0,0,0,.4); }
  .toast.show { opacity: 1; transform: translate(-50%, 0); }

  @media (max-width: 760px) {
    .top-in { padding: 12px 16px; gap: 10px; }
    .tools { flex-basis: 100%; }
    .search { max-width: none; }
    .picker { max-width: 46%; }
    main { padding: 16px 16px 48px; }
    .hero { grid-template-columns: 1fr; gap: 14px; padding: 10px; margin-bottom: 26px; }
    .hero .info { padding: 2px 6px 8px; gap: 10px; }
    .grid { gap: 20px; }
  }
  @media (prefers-reduced-motion: reduce) { *, *::before { animation: none !important; transition: none !important; } }
`;

/** HTML da página. title = nome no topo; subtitle = linha de baixo enquanto carrega. */
export function pageHtml({ title, siteName, picker }) {
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#09090b">
<meta name="robots" content="noindex">
<title>${esc(title)} · ${esc(siteName)}</title>
<style>${CSS}</style>
</head>
<body>
<header class="top"><div class="top-in">
  <div class="brand"><span class="mark" aria-hidden="true">${ICON.logo}</span><div class="brand-text"><h1 id="titulo">${esc(title)}</h1><p id="sub">Carregando…</p></div></div>
  <div class="tools">
    ${picker ? '<a class="all-link" href="/todas" title="Ver todas as transmissões salvas no Drive"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>Todas</a>' : ''}
    ${picker ? '<select id="projeto" class="picker" aria-label="Transmissão" hidden></select>' : ''}
    <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="busca" type="search" placeholder="Buscar replay" aria-label="Buscar replays" autocomplete="off"></label>
  </div>
</div></header>
<main>
  <p class="source" id="fonte"></p>
  <section class="hero" id="destaque" aria-label="Replay mais recente"></section>
  <nav class="chips" id="pastas" aria-label="Pastas"></nav>
  <h2 class="section-title" id="secao"></h2>
  <section class="grid" id="lista" aria-live="polite"></section>
</main>
<div class="toast" id="aviso" role="status"></div>
<script src="app.js"></script>
</body>
</html>`;
}

/** Script da página (servido como app.js). */
export function pageScript(config) {
  return `(() => {
  const CFG = ${JSON.stringify(config)};
  const base = CFG.mode === 'estudio' ? location.pathname.replace(/\\/+$/, '') : '';
  const $ = (id) => document.getElementById(id);
  const list = $('lista'), hero = $('destaque'), chips = $('pastas'), section = $('secao'), sub = $('sub'), title = $('titulo'), search = $('busca'), sourceEl = $('fonte'), toast = $('aviso');
  const picker = $('projeto');
  const params = new URLSearchParams(location.search);
  let chosen = params.get('p') || params.get('projeto') || '';
  let view = null, shown = '', folder = 'todos', heroKey = null, firstLoad = true;
  // Cartões já na tela: reaproveitados ao atualizar (um vídeo tocando não para quando chega outro replay).
  const cards = new Map();

  const SVG = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4m0 0L8 8m4-4 4 4M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12"/></svg>',
    film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>',
  };
  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
    for (const k of kids) if (k !== null && k !== undefined) e.append(k);
    return e;
  };
  const icon = (name) => { const s = document.createElement('span'); s.innerHTML = SVG[name]; return s.firstChild; };

  const size = (b) => !b ? '' : b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const dur = (s) => {
    if (s === null || s === undefined || !isFinite(s)) return '';
    if (s < 60) return s.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s';
    const m = Math.floor(s / 60), r = Math.round(s % 60);
    return m + ':' + String(r).padStart(2, '0');
  };
  const ago = (ms) => {
    if (!ms) return '';
    const s = (Date.now() - ms) / 1000;
    if (s < 45) return 'agora';
    if (s < 3600) return 'há ' + Math.max(1, Math.round(s / 60)) + ' min';
    if (s < 6 * 3600) return 'há ' + Math.round(s / 3600) + ' h';
    const d = new Date(ms), today = new Date();
    const time = d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    if (d.toDateString() === today.toDateString()) return 'hoje, ' + time;
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '') + ', ' + time;
  };
  /** "30/11/2026 19:10" */
  const when = (ms) => {
    if (!ms) return '';
    const d = new Date(ms);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };
  const isNew = (ms) => ms && Date.now() - ms < 10 * 60 * 1000;
  // Embaixo do nome: data e hora em que o replay foi criado.
  const metaText = (it) => [when(it.createdAt), it.cut ? 'cortado' : '', size(it.bytes)].filter(Boolean).join(' · ');
  const sigOf = (it) => JSON.stringify([it.name, it.src, it.download, it.note, it.seconds, it.bytes, it.cut]);

  let toastTimer = null;
  const notify = (text) => {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  };
  const share = async (it) => {
    const url = new URL(it.download, location.href).href;
    try {
      if (navigator.share) { await navigator.share({ title: it.name, url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); notify('Link copiado'); }
    catch (e) { prompt('Copie o link do replay:', url); }
  };

  /** Player oficial do Drive (site público): quando o vídeo não abre pelo servidor. */
  const drivePlayer = (it) => el('iframe', { src: 'https://drive.google.com/file/d/' + encodeURIComponent(it.key) + '/preview', allow: 'autoplay; fullscreen', allowfullscreen: true, loading: 'lazy', title: it.name });


  // Prévia: a miniatura que o próprio Google Drive gera (~60 KB, chega em menos de 1 s), em vez de abrir o vídeo
  // (cada prévia baixava o começo do MP4 pelo servidor: segundos por cartão, todos ao mesmo tempo). O vídeo só
  // carrega ao tocar. Vídeo recém-enviado ainda sem miniatura: volta a mostrar o 1º quadro do próprio vídeo.
  const THUMB = (id) => 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(id) + '=w480-h270';
  const poster = (id, onFail) => {
    const img = el('img', { class: 'poster', alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', src: THUMB(id) });
    img.addEventListener('error', () => { img.remove(); onFail(); }, { once: true });
    return img;
  };
  const card = (it) => {
    const site = CFG.mode === 'site' && it.key;
    const video = el('video', { preload: site ? 'none' : 'metadata', playsinline: true, src: it.src });
    const thumb = el('div', { class: 'thumb' }, video);
    if (site) thumb.append(poster(it.key, () => { video.preload = 'metadata'; video.load(); }));
    const playBtn = el('button', { type: 'button', class: 'play', 'aria-label': 'Assistir ' + it.name }, el('i', null, icon('play')));
    const start = () => {
      thumb.classList.add('playing');
      video.controls = true;
      // Pausa os outros: um replay de cada vez.
      for (const v of document.querySelectorAll('.thumb.playing video')) if (v !== video) v.pause();
      void video.play().catch(() => undefined);
    };
    playBtn.addEventListener('click', start);
    video.addEventListener('play', () => thumb.classList.add('playing'));
    if (CFG.mode === 'site') video.addEventListener('error', () => { if (video.isConnected) { thumb.classList.add('playing'); video.replaceWith(drivePlayer(it)); } }, { once: true });
    thumb.append(playBtn);
    if (dur(it.seconds)) thumb.append(el('span', { class: 'tag tag-dur' }, dur(it.seconds)));
    if (isNew(it.createdAt)) thumb.append(el('span', { class: 'tag tag-new' }, 'NOVO'));
    const meta = el('p', { class: 'meta', 'data-at': String(it.createdAt || '') }, metaText(it));
    meta._item = it;
    const down = el('a', { class: 'icon-btn', href: it.download, title: 'Baixar', 'aria-label': 'Baixar ' + it.name, ...(CFG.mode === 'site' ? { target: '_blank', rel: 'noopener' } : { download: '' }) }, icon('down'), el('span', { class: 'lbl' }, 'Baixar'));
    const shareBtn = el('button', { type: 'button', class: 'icon-btn', title: 'Compartilhar', 'aria-label': 'Compartilhar ' + it.name }, icon('share'), el('span', { class: 'lbl' }, 'Compartilhar'));
    shareBtn.addEventListener('click', () => share(it));
    const text = el('div', { class: 'text' }, el('span', { class: 'eyebrow' }, 'Último replay'), el('h3', { class: 'name', title: it.name }, it.name), meta, it.note ? el('p', { class: 'note' }, it.note) : null);
    // Renomear (site público com a edição configurada): muda o nome no próprio Google Drive.
    let editBtn = null;
    if (CFG.mode === 'site' && it.file) {
      editBtn = el('button', { type: 'button', class: 'icon-btn', title: 'Renomear', 'aria-label': 'Renomear ' + it.name }, icon('edit'), el('span', { class: 'lbl' }, 'Renomear'));
      editBtn.addEventListener('click', () => renameVideo(it));
    }
    const article = el('article', { class: 'clip' }, thumb, el('div', { class: 'info' }, text, el('div', { class: 'actions' }, editBtn, down, shareBtn)));
    article._video = video;
    return article;
  };
  /** Pede o nome novo (e a senha de edição, guardada neste navegador depois do primeiro acerto) e renomeia no Drive. */
  const renameVideo = async (it) => {
    if (!view || !view.edit) { notify('Renomear ainda não está ligado: falta configurar GOOGLE_SERVICE_ACCOUNT e EDIT_PASSWORD no Easypanel'); return; }
    const current = String(it.file || it.name).replace(/\.(mp4|mov|m4v|webm)$/i, '');
    const nome = prompt('Novo nome do replay:', current);
    if (nome === null || !nome.trim() || nome.trim() === current) return;
    const senha = localStorage.getItem('senha-edicao') || prompt('Senha de edição do site:');
    if (!senha) return;
    try {
      const r = await fetch('/renomear', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Senha': senha }, body: JSON.stringify({ id: it.key, nome: nome.trim() }) });
      const b = await r.json().catch(() => ({}));
      if (r.status === 401) { localStorage.removeItem('senha-edicao'); notify('Senha de edição errada'); return; }
      if (!b.ok) { notify(b.error || 'Não deu para renomear'); return; }
      localStorage.setItem('senha-edicao', senha);
      notify('Nome alterado no Drive');
      cards.delete(it.key);
      shown = '';
      refresh();
    } catch (e) { notify('Sem conexão com o site'); }
  };
  const cardFor = (it) => {
    const sig = sigOf(it);
    const cached = cards.get(it.key);
    if (cached && cached.sig === sig) return cached.el;
    const fresh = card(it);
    fresh.dataset.novo = cached || firstLoad ? '' : '1';
    cards.set(it.key, { sig, el: fresh });
    return fresh;
  };
  /** Troca os filhos só se mudaram (mover um vídeo tocando o faria parar). */
  const setChildren = (parent, kids) => {
    const now = [...parent.children];
    if (now.length === kids.length && now.every((n, i) => n === kids[i])) return;
    parent.replaceChildren(...kids);
  };
  const state = (kind, iconName, strong, small) => el('div', { class: 'state' + (kind ? ' ' + kind : ''), style: 'grid-column: 1 / -1' }, icon(iconName), el('strong', null, strong), small ? el('span', null, small) : null);
  const skeleton = () => {
    hero.replaceChildren();
    list.replaceChildren(...Array.from({ length: 6 }, () => el('div', { class: 'skeleton' }, el('div', { class: 'thumb' }), el('div', { class: 'bar' }), el('div', { class: 'bar' }))));
  };

  const render = () => {
    const q = search.value.trim().toLowerCase();
    const all = view.groups.flatMap((g) => g.items.map((it) => ({ ...it, group: g.id })));
    all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    const total = all.length;
    const named = view.groups.filter((g) => g.name !== null && g.items.length);
    if (folder !== 'todos' && !view.groups.some((g) => g.id === folder && g.items.length)) folder = 'todos';
    const label = view.project || '';
    title.textContent = CFG.title;
    sub.textContent = [label, total + (total === 1 ? ' replay' : ' replays')].filter(Boolean).join(' · ');
    document.title = (label ? CFG.title + ' · ' + label : CFG.title) + ' · ' + CFG.siteName;
    sourceEl.textContent = view.source || '';
    const matches = (it) => !q || (it.name + ' ' + (it.note || '')).toLowerCase().includes(q);
    const items = all.filter((it) => (folder === 'todos' || it.group === folder) && matches(it));
    // Destaque: o mais novo (sem busca e com "Todos"). Se ele está tocando, fica até pausar.
    const playingHero = heroKey && cards.get(heroKey) && !cards.get(heroKey).el._video.paused;
    // Sem destaque grande no topo: todos os replays do mesmo tamanho na grade.
    const showHero = false;
    const heroItem = !showHero ? null : playingHero ? all.find((it) => it.key === heroKey) || items[0] : items[0];
    const rest = heroItem ? items.filter((it) => it.key !== heroItem.key) : items;
    const key = JSON.stringify([q, folder, view.projectId, view.source, heroItem && heroItem.key, named.map((g) => [g.id, g.items.length]), items.map((it) => [it.key, sigOf(it)])]);
    if (key === shown) return;
    shown = key;

    // Pastas (chips): só quando há pastas.
    if (named.length) {
      const loose = view.groups.find((g) => g.name === null && g.items.length);
      const entries = [{ id: 'todos', name: 'Todos', n: total }, ...named.map((g) => ({ id: g.id, name: g.name, n: g.items.length })), ...(loose ? [{ id: loose.id, name: 'Fora de pasta', n: loose.items.length }] : [])];
      chips.replaceChildren(...entries.map((c) => {
        const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(c.id === folder) }, c.name, el('span', null, String(c.n)));
        b.addEventListener('click', () => { folder = c.id; shown = ''; render(); });
        return b;
      }));
    } else chips.replaceChildren();

    const alive = new Set(items.map((it) => it.key));
    if (heroItem) {
      heroKey = heroItem.key;
      const h = cardFor(heroItem);
      setChildren(hero, [h]);
    } else {
      heroKey = null;
      setChildren(hero, []);
    }
    section.textContent = '';
    if (total === 0) setChildren(list, [state('', 'film', 'Nenhum replay ainda', 'Os lances aparecem aqui assim que o operador cortar o replay.')]);
    else if (items.length === 0) setChildren(list, [state('', 'search', 'Nada encontrado', 'Tente outra palavra.')]);
    else setChildren(list, rest.map(cardFor));
    for (const k of [...cards.keys()]) if (!alive.has(k)) cards.delete(k);
    firstLoad = false;
  };

  // ─── Dados ───────────────────────────────────────────────────────────────────────────────────────────────
  const fromDrive = (d) => ({
    project: d.project, projectId: d.projectId || null, edit: d.edit === true,
    source: CFG.mode === 'estudio' ? 'Pasta do projeto no Google Drive' : '',
    groups: d.groups.map((g) => ({ id: g.name === null ? '__sem__' : 'g:' + g.name, name: g.name, items: g.videos.map((v) => ({
      key: v.id, name: v.name, file: v.file || '', createdAt: v.createdAt, seconds: v.seconds, bytes: v.bytes, note: '', cut: false,
      src: (CFG.mode === 'site' && v.src ? v.src : base + '/d/' + encodeURIComponent(v.id)) + '#t=0.1',
      download: CFG.mode === 'site' && v.download ? v.download : base + '/d/' + encodeURIComponent(v.id) + '?baixar=1&nome=' + encodeURIComponent(v.name),
    })) })),
  });
  const fromLocal = (data, error) => ({
    project: data.project, projectId: null,
    source: (error ? 'Google Drive indisponível (' + error + '): ' : 'Google Drive não conectado: ') + 'replays deste computador',
    groups: [...data.folders.map((f) => ({ id: f.id, name: f.name })), { id: '__sem__', name: null }].map((g) => ({ id: g.id, name: g.name, items: data.clips.filter((c) => (c.folder ?? '__sem__') === g.id).map((c) => {
      const src = base + '/v/' + encodeURIComponent(c.id);
      const cut = c.start > 0 || c.end !== null;
      return { key: c.id, name: c.name, createdAt: c.createdAt, seconds: Math.max(0, (c.end ?? c.seconds) - c.start), bytes: c.bytes, note: c.note || '', cut,
        src: src + (cut ? '#t=' + c.start + (c.end !== null ? ',' + c.end : '') : '#t=0.1'), download: src + '?baixar=1' };
    }) })),
  });
  const showError = (message) => {
    if (view) return;
    hero.replaceChildren();
    chips.replaceChildren();
    sub.textContent = 'Indisponível';
    list.replaceChildren(state('error', 'alert', 'Não deu para carregar os replays', message));
  };
  const load = async () => {
    try {
      let next;
      if (CFG.mode === 'site') {
        const d = await fetch('/drive' + (chosen ? '?p=' + encodeURIComponent(chosen) : ''), { cache: 'no-store' }).then((r) => r.json());
        if (!d.available) throw new Error(d.error || 'Replays indisponíveis no momento.');
        next = fromDrive(d);
      } else {
        const d = await fetch(base + '/drive', { cache: 'no-store' }).then((r) => { if (r.status === 404) throw new Error('Link inválido ou trocado. Peça o link novo ao operador.'); return r.json(); });
        if (d.available) next = fromDrive(d);
        else {
          const res = await fetch(base + '/lista', { cache: 'no-store' });
          if (!res.ok) throw new Error('Erro ' + res.status);
          next = fromLocal(await res.json(), d.error);
        }
      }
      if (view && view.projectId !== next.projectId) { cards.clear(); shown = ''; firstLoad = true; }
      view = next;
      render();
    } catch (e) {
      showError(String((e && e.message) || e));
    }
  };
  let loading = null, again = false;
  const refresh = () => {
    if (loading) { again = true; return; }
    loading = load().finally(() => { loading = null; if (again) { again = false; refresh(); } });
  };

  if (picker) {
    const loadProjects = async () => {
      const r = await fetch('/projetos', { cache: 'no-store' });
      if (!r.ok) return;
      const { projects } = await r.json();
      picker.hidden = projects.length < 2;
      picker.replaceChildren(...projects.map((p, i) => el('option', { value: i === 0 ? '' : p.id }, p.name + (i === 0 ? ' (atual)' : ''))));
      picker.value = projects.some((p, i) => i > 0 && p.id === chosen) ? chosen : '';
    };
    picker.addEventListener('change', () => {
      chosen = picker.value;
      const u = new URL(location.href);
      u.searchParams.delete('projeto');
      if (chosen) u.searchParams.set('p', chosen); else u.searchParams.delete('p');
      history.replaceState(null, '', u);
      view = null; cards.clear(); shown = ''; folder = 'todos'; firstLoad = true;
      skeleton();
      refresh();
    });
    loadProjects().catch(() => undefined);
    setInterval(() => loadProjects().catch(() => undefined), 60000);
  }
  search.addEventListener('input', () => view && render());
  if (CFG.mode === 'estudio') {
    // O Estúdio avisa na hora quando sai replay novo (ou muda algum).
    try { const events = new EventSource(base + '/eventos'); events.onmessage = refresh; events.onopen = refresh; } catch (e) { /* fica a conferência periódica */ }
  }
  skeleton();
  refresh();
  setInterval(refresh, 10000);
  // "há 3 min" continua certo sem recarregar a lista.
  setInterval(() => { for (const m of document.querySelectorAll('.meta')) if (m._item) m.textContent = metaText(m._item); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();`;
}
