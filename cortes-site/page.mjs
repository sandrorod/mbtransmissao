// Página do site dos vídeos. Mesmo visual da página de replays do Estúdio ao Vivo (obs/replay-site/page.mjs).
// Uma página só, dois modos decididos pelo endereço:
//   /            master: todos os projetos (pastas dentro da pasta escolhida no app)
//   /p/<projeto> um projeto: destaque do vídeo mais novo, filtro Jogo completo / Cestas / Jogadas, busca, baixar
// Sem dependências e sem script dentro do HTML (a política de segurança só aceita o app.js).

const ICON = {
  logo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 2v20M2 12h20M5.2 4.8c3.6 3.9 3.6 10.5 0 14.4M18.8 4.8c-3.6 3.9-3.6 10.5 0 14.4"/></svg>',
};

const CSS = `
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
  a { color: inherit; }

  .top { position: sticky; top: 0; z-index: 10; background: rgba(9,9,11,.72); backdrop-filter: saturate(160%) blur(16px); -webkit-backdrop-filter: saturate(160%) blur(16px); border-bottom: 1px solid var(--line); }
  .top-in { max-width: 1240px; margin: 0 auto; padding: 14px 20px; display: flex; align-items: center; gap: 14px; flex-wrap: wrap; }
  .brand { display: flex; align-items: center; gap: 12px; min-width: 0; flex: 1 1 260px; text-decoration: none; }
  .mark { flex: none; width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; background: linear-gradient(140deg, #ffbf47, #f08c00); color: var(--accent-ink); box-shadow: 0 6px 20px rgba(245,165,36,.25); }
  .mark svg { width: 20px; height: 20px; }
  .brand-text { min-width: 0; }
  .brand h1 { margin: 0; font-size: 17px; font-weight: 700; letter-spacing: -.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .brand p { margin: 0; color: var(--muted); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .tools { display: flex; gap: 8px; flex: 1 1 320px; justify-content: flex-end; min-width: 0; }
  .search { position: relative; flex: 1 1 220px; max-width: 320px; }
  .search svg { position: absolute; left: 12px; top: 50%; width: 16px; height: 16px; transform: translateY(-50%); color: var(--faint); pointer-events: none; }
  .search input { width: 100%; height: 40px; padding: 0 14px 0 36px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); outline: none; transition: border-color .15s, background .15s; }
  .search input:focus { border-color: rgba(245,165,36,.55); background: var(--surface-2); }
  .search input::placeholder { color: var(--faint); }
  .btn { height: 40px; padding: 0 14px; display: inline-flex; align-items: center; gap: 8px; border: 1px solid var(--line); border-radius: 12px; background: var(--surface); color: var(--muted); font-size: 14px; font-weight: 600; text-decoration: none; white-space: nowrap; transition: all .15s; }
  .btn:hover { color: var(--text); border-color: var(--line-2); }
  .btn svg { width: 16px; height: 16px; }
  .btn[hidden] { display: none; }

  main { max-width: 1240px; margin: 0 auto; padding: 22px 20px 64px; }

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
  .tag-cat { left: 10px; bottom: 10px; background: rgba(0,0,0,.7); color: #fff; }

  .info { display: flex; align-items: flex-start; gap: 10px; padding: 12px 2px 0; }
  .text { flex: 1; min-width: 0; }
  .name { margin: 0; font-size: 15px; font-weight: 650; line-height: 1.35; overflow-wrap: anywhere; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
  .meta { margin: 3px 0 0; color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums; }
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

  /* Master: um cartão por projeto. */
  .project { display: block; min-width: 0; text-decoration: none; border-radius: calc(var(--radius) + 4px); outline: none; }
  .project .thumb { transition: transform .2s, box-shadow .2s; }
  .project:hover .thumb, .project:focus-visible .thumb { transform: translateY(-2px); box-shadow: 0 0 0 2px var(--accent), 0 16px 40px rgba(0,0,0,.45); }
  .project .empty { position: absolute; inset: 0; display: grid; place-items: center; color: var(--faint); background: linear-gradient(160deg, var(--surface-2), var(--surface)); }
  .project .empty svg { width: 40px; height: 40px; }
  .project .shade { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,0) 40%, rgba(0,0,0,.65)); }
  .project .count { position: absolute; right: 10px; bottom: 10px; z-index: 1; padding: 3px 9px; border-radius: 8px; background: rgba(0,0,0,.7); color: #fff; font-size: 12px; font-weight: 700; font-variant-numeric: tabular-nums; }
  .project .name { font-size: 16.5px; }
  .pills { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
  .pill { padding: 2px 9px; border-radius: 999px; background: var(--surface); box-shadow: inset 0 0 0 1px var(--line); color: var(--muted); font-size: 12px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .pill b { color: var(--text); font-weight: 700; }
  .pill.err { color: #fca5a5; }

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
    main { padding: 16px 16px 48px; }
    .hero { grid-template-columns: 1fr; gap: 14px; padding: 10px; margin-bottom: 26px; }
    .hero .info { padding: 2px 6px 8px; gap: 10px; }
    .grid { gap: 20px; }
  }
  @media (prefers-reduced-motion: reduce) { *, *::before { animation: none !important; transition: none !important; } }
`;

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** HTML da página (o mesmo para a master e para os projetos; o app.js decide pelo endereço). */
export function pageHtml({ siteName }) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#09090b">
<meta name="robots" content="noindex">
<title>${esc(siteName)}</title>
<style>${CSS}</style>
</head>
<body>
<header class="top"><div class="top-in">
  <a class="brand" href="/" id="marca"><span class="mark" aria-hidden="true">${ICON.logo}</span><div class="brand-text"><h1 id="titulo">${esc(siteName)}</h1><p id="sub">Carregando…</p></div></a>
  <div class="tools">
    <a class="btn" id="voltar" href="/" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>Todos os projetos</a>
    <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="busca" type="search" placeholder="Buscar" aria-label="Buscar" autocomplete="off"></label>
  </div>
</div></header>
<main>
  <section class="hero" id="destaque" aria-label="Vídeo mais recente"></section>
  <nav class="chips" id="pastas" aria-label="Categorias"></nav>
  <h2 class="section-title" id="secao"></h2>
  <section class="grid" id="lista" aria-live="polite"></section>
</main>
<div class="toast" id="aviso" role="status"></div>
<script src="/app.js"></script>
</body>
</html>`;
}

/** Script da página (servido como /app.js). */
export function pageScript(config) {
  return `(() => {
  const CFG = ${JSON.stringify(config)};
  const $ = (id) => document.getElementById(id);
  const list = $('lista'), hero = $('destaque'), chips = $('pastas'), section = $('secao'), sub = $('sub'), title = $('titulo'), search = $('busca'), toast = $('aviso');
  const back = $('voltar');
  const pm = /^\\/p\\/([^/]+)\\/?$/.exec(location.pathname);
  const projectKey = pm ? decodeURIComponent(pm[1]) : null;
  let view = null, shown = '', folder = 'todos', heroKey = null, firstLoad = true;
  // Cartões já na tela: reaproveitados ao atualizar (um vídeo tocando não para quando chega outro).
  const cards = new Map();

  const SVG = {
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5Z"/></svg>',
    down: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v11m0 0-4.5-4.5M12 15l4.5-4.5M5 19.5h14"/></svg>',
    edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z"/><path d="m13.5 6.5 4 4"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V4m0 0L8 8m4-4 4 4M6 12v6.5A1.5 1.5 0 0 0 7.5 20h9a1.5 1.5 0 0 0 1.5-1.5V12"/></svg>',
    film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="3"/><path d="M7 4v16M17 4v16M3 9h4M3 15h4M17 9h4M17 15h4"/></svg>',
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>',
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

  const size = (b) => !b ? '' : b >= 1073741824 ? (b / 1073741824).toFixed(1).replace('.', ',') + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
  const dur = (s) => {
    if (s === null || s === undefined || !isFinite(s)) return '';
    if (s < 60) return s.toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s';
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = Math.round(s % 60);
    return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(r).padStart(2, '0');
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
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' }).replace('.', '') + ', ' + time;
  };
  /** "30/11/2026 19:10" */
  const when = (ms) => {
    if (!ms) return '';
    const d = new Date(ms);
    return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  };
  /** "3 cestas · 1 jogada · 1 jogo completo" (na ordem das pastas). */
  const countsText = (counts, labels) => Object.entries(counts).filter(([, n]) => n > 0).map(([id, n]) => {
    const label = String(labels[id] || id).toLowerCase();
    return n + ' ' + (n === 1 ? label.replace(/s$/, '').replace(/s( |$)/, '$1') : label);
  }).join(' · ');
  const isNew = (ms) => ms && Date.now() - ms < 10 * 60 * 1000;
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

  let toastTimer = null;
  const notify = (text) => {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), 2200);
  };
  const copyOrShare = async (name, url) => {
    try { if (navigator.share) { await navigator.share({ title: name, url }); return; } }
    catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); notify('Link copiado'); }
    catch (e) { prompt('Copie o link:', url); }
  };
  const state = (kind, iconName, strong, small) => el('div', { class: 'state' + (kind ? ' ' + kind : ''), style: 'grid-column: 1 / -1' }, icon(iconName), el('strong', null, strong), small ? el('span', null, small) : null);
  const skeleton = () => {
    hero.replaceChildren();
    list.replaceChildren(...Array.from({ length: 6 }, () => el('div', { class: 'skeleton' }, el('div', { class: 'thumb' }), el('div', { class: 'bar' }), el('div', { class: 'bar' }))));
  };
  const setChildren = (parent, kids) => {
    const now = [...parent.children];
    if (now.length === kids.length && now.every((n, i) => n === kids[i])) return;
    parent.replaceChildren(...kids);
  };
  const showError = (message) => {
    if (view) return;
    hero.replaceChildren();
    chips.replaceChildren();
    sub.textContent = 'Indisponível';
    list.replaceChildren(state('error', 'alert', 'Não deu para carregar os vídeos', message));
  };


  // Prévia: a miniatura que o próprio Google Drive gera (~60 KB, chega em menos de 1 s), em vez de abrir o vídeo
  // (cada prévia baixava o começo do MP4 pelo servidor: segundos por cartão, todos ao mesmo tempo). O vídeo só
  // carrega ao tocar. Vídeo recém-enviado ainda sem miniatura: volta a mostrar o 1º quadro do próprio vídeo.
  const THUMB = (id) => 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(id) + '=w480-h270';
  const poster = (id, onFail) => {
    const img = el('img', { class: 'poster', alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', src: THUMB(id) });
    img.addEventListener('error', () => { img.remove(); onFail(); }, { once: true });
    return img;
  };

  // ─── Master: todos os projetos ────────────────────────────────────────────────────────────────────────
  const projectCard = (p) => {
    const thumb = el('div', { class: 'thumb' });
    const empty = () => el('div', { class: 'empty' }, icon('folder'));
    if (p.cover) {
      // Capa = miniatura do Drive; sem miniatura ainda, o 1º quadro do vídeo; se nem ele abrir, o ícone da pasta.
      thumb.append(poster(p.cover.id, () => {
        const v = el('video', { preload: 'metadata', muted: true, playsinline: true, src: p.cover.src + '#t=0.5' });
        v.addEventListener('error', () => v.replaceWith(empty()), { once: true });
        thumb.prepend(v);
      }));
    } else thumb.append(empty());
    thumb.append(el('div', { class: 'shade' }), el('span', { class: 'count' }, plural(p.videos, 'vídeo', 'vídeos')));
    if (isNew(p.lastAt) && p.videos) thumb.append(el('span', { class: 'tag tag-new' }, 'NOVO'));
    // Embaixo do nome, numa linha só: data/hora de criação e quantos vídeos de cada tipo.
    const meta = el('p', { class: 'meta' }, [when(p.createdAt), p.videos ? countsText(p.counts, p.labels) : 'sem vídeos ainda', p.error ? 'erro ao ler' : ''].filter(Boolean).join(' · '));
    return el('a', { class: 'project', href: '/p/' + encodeURIComponent(p.id), title: p.name }, thumb, el('div', { class: 'info' }, el('div', { class: 'text' }, el('h3', { class: 'name' }, p.name), meta)));
  };
  const renderMaster = () => {
    const q = search.value.trim().toLowerCase();
    const all = view.projects;
    const items = all.filter((p) => !q || p.name.toLowerCase().includes(q));
    const videos = all.reduce((s, p) => s + p.videos, 0);
    sub.textContent = plural(all.length, 'projeto', 'projetos') + ' · ' + plural(videos, 'vídeo', 'vídeos');
    const key = JSON.stringify([q, items.map((p) => [p.id, p.videos, p.lastAt, p.cover && p.cover.id, p.error])]);
    if (key === shown) return;
    shown = key;
    section.textContent = items.length ? 'Projetos' : '';
    if (!all.length) list.replaceChildren(state('', 'folder', 'Nenhum projeto ainda', 'Os projetos aparecem aqui quando o app envia o primeiro vídeo ao Drive.'));
    else if (!items.length) list.replaceChildren(state('', 'search', 'Nada encontrado', 'Tente outro nome.'));
    else list.replaceChildren(...items.map(projectCard));
  };

  // ─── Projeto ──────────────────────────────────────────────────────────────────────────────────────────
  const drivePlayer = (it) => el('iframe', { src: 'https://drive.google.com/file/d/' + encodeURIComponent(it.id) + '/preview', allow: 'autoplay; fullscreen', allowfullscreen: true, loading: 'lazy', title: it.name });
  const sigOf = (it) => JSON.stringify([it.name, it.src, it.seconds, it.bytes]);
  const card = (it) => {
    const video = el('video', { preload: 'none', playsinline: true, src: it.src + '#t=0.1' });
    const thumb = el('div', { class: 'thumb' }, video);
    if (it.id || it.key) thumb.append(poster(it.id || it.key, () => { video.preload = 'metadata'; video.load(); }));
    const playBtn = el('button', { type: 'button', class: 'play', 'aria-label': 'Assistir ' + it.name }, el('i', null, icon('play')));
    const start = () => {
      thumb.classList.add('playing');
      video.controls = true;
      for (const v of document.querySelectorAll('.thumb.playing video')) if (v !== video) v.pause();
      void video.play().catch(() => undefined);
    };
    playBtn.addEventListener('click', start);
    video.addEventListener('play', () => thumb.classList.add('playing'));
    // O Drive às vezes recusa o vídeo pelo servidor: troca para o player oficial dele.
    video.addEventListener('error', () => { if (video.isConnected) { thumb.classList.add('playing'); video.replaceWith(drivePlayer(it)); } }, { once: true });
    thumb.append(playBtn);
    if (dur(it.seconds)) thumb.append(el('span', { class: 'tag tag-dur' }, dur(it.seconds)));
    if (isNew(it.createdAt)) thumb.append(el('span', { class: 'tag tag-new' }, 'NOVO'));
    if (folder === 'todos' && it.groupName) thumb.append(el('span', { class: 'tag tag-cat' }, it.groupName));
    const meta = el('p', { class: 'meta' }, [when(it.createdAt), size(it.bytes)].filter(Boolean).join(' · '));
    meta._item = it;
    const down = el('a', { class: 'icon-btn', href: it.download, target: '_blank', rel: 'noopener', title: 'Baixar ' + it.file, 'aria-label': 'Baixar ' + it.name }, icon('down'), el('span', { class: 'lbl' }, 'Baixar'));
    const shareBtn = el('button', { type: 'button', class: 'icon-btn', title: 'Compartilhar', 'aria-label': 'Compartilhar ' + it.name }, icon('share'), el('span', { class: 'lbl' }, 'Compartilhar'));
    shareBtn.addEventListener('click', () => copyOrShare(it.name, new URL(it.download, location.href).href));
    const text = el('div', { class: 'text' }, el('span', { class: 'eyebrow' }, 'Mais recente'), el('h3', { class: 'name', title: it.file }, it.name), meta);
    // Renomear (só quando o site tem a edição configurada): muda o nome no próprio Google Drive.
    let editBtn = null;
    {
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
    const nome = prompt('Novo nome do vídeo:', current);
    if (nome === null || !nome.trim() || nome.trim() === current) return;
    const senha = localStorage.getItem('senha-edicao') || prompt('Senha de edição do site:');
    if (!senha) return;
    try {
      const r = await fetch('/api/renomear', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Senha': senha }, body: JSON.stringify({ id: it.id, nome: nome.trim() }) });
      const b = await r.json().catch(() => ({}));
      if (r.status === 401) { localStorage.removeItem('senha-edicao'); notify('Senha de edição errada'); return; }
      if (!b.ok) { notify(b.error || 'Não deu para renomear'); return; }
      localStorage.setItem('senha-edicao', senha);
      notify('Nome alterado no Drive');
      cards.delete(it.id);
      shown = '';
      refresh();
    } catch (e) { notify('Sem conexão com o site'); }
  };
  const cardFor = (it) => {
    const sig = sigOf(it) + folder;
    const cached = cards.get(it.id);
    if (cached && cached.sig === sig) return cached.el;
    const fresh = card(it);
    fresh.dataset.novo = cached || firstLoad ? '' : '1';
    cards.set(it.id, { sig, el: fresh });
    return fresh;
  };
  const renderProject = () => {
    if (view.missing) {
      title.textContent = projectKey;
      sub.textContent = 'Projeto não encontrado';
      hero.replaceChildren(); chips.replaceChildren(); section.textContent = '';
      list.replaceChildren(state('', 'folder', 'Projeto não encontrado', 'Ele ainda não tem vídeos no Drive, ou foi renomeado. Veja todos os projetos.'));
      return;
    }
    const q = search.value.trim().toLowerCase();
    const groups = view.groups.filter((g) => g.videos.length);
    const all = groups.flatMap((g) => g.videos.map((v) => ({ ...v, group: g.id, groupName: g.name })));
    all.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    if (folder !== 'todos' && !groups.some((g) => g.id === folder)) folder = 'todos';
    title.textContent = view.project;
    document.title = view.project + ' · ' + CFG.siteName;
    sub.textContent = [plural(all.length, 'vídeo', 'vídeos'), size(all.reduce((s, v) => s + v.bytes, 0))].filter(Boolean).join(' · ');
    const items = all.filter((it) => (folder === 'todos' || it.group === folder) && (!q || (it.name + ' ' + it.file).toLowerCase().includes(q)));
    const playingHero = heroKey && cards.get(heroKey) && !cards.get(heroKey).el._video.paused;
    // Sem destaque grande no topo: todos os vídeos do mesmo tamanho na grade.
    const showHero = false;
    const heroItem = !showHero ? null : playingHero ? all.find((it) => it.id === heroKey) || items[0] : items[0];
    const rest = heroItem ? items.filter((it) => it.id !== heroItem.id) : items;
    const key = JSON.stringify([q, folder, view.projectId, heroItem && heroItem.id, groups.map((g) => [g.id, g.videos.length]), items.map((it) => [it.id, sigOf(it)])]);
    if (key === shown) return;
    shown = key;

    if (groups.length > 1) {
      const entries = [{ id: 'todos', name: 'Todos', n: all.length }, ...groups.map((g) => ({ id: g.id, name: g.name, n: g.videos.length }))];
      chips.replaceChildren(...entries.map((c) => {
        const b = el('button', { type: 'button', class: 'chip', 'aria-pressed': String(c.id === folder) }, c.name, el('span', null, String(c.n)));
        b.addEventListener('click', () => { folder = c.id; shown = ''; renderProject(); });
        return b;
      }));
    } else chips.replaceChildren();

    const alive = new Set(items.map((it) => it.id));
    heroKey = heroItem ? heroItem.id : null;
    setChildren(hero, heroItem ? [cardFor(heroItem)] : []);
    section.textContent = '';
    if (all.length === 0) setChildren(list, [state('', 'film', 'Nenhum vídeo ainda', 'Os vídeos aparecem aqui assim que o app termina de enviar ao Drive.')]);
    else if (items.length === 0) setChildren(list, [state('', 'search', 'Nada encontrado', 'Tente outra palavra.')]);
    else setChildren(list, rest.map(cardFor));
    for (const k of [...cards.keys()]) if (!alive.has(k)) cards.delete(k);
    firstLoad = false;
  };

  // ─── Dados ────────────────────────────────────────────────────────────────────────────────────────────
  const render = () => (projectKey ? renderProject() : renderMaster());
  const load = async () => {
    try {
      const url = projectKey ? '/api/projeto?p=' + encodeURIComponent(projectKey) : '/api/projetos';
      const d = await fetch(url, { cache: 'no-store' }).then((r) => r.json());
      if (!d.available) throw new Error(d.error || 'Vídeos indisponíveis no momento.');
      view = d;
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

  back.hidden = !projectKey;
  search.placeholder = projectKey ? 'Buscar vídeo' : 'Buscar projeto';
  search.addEventListener('input', () => { shown = ''; if (view) render(); });
  skeleton();
  refresh();
  setInterval(refresh, projectKey ? 15000 : 30000);
  setInterval(() => { for (const m of document.querySelectorAll('.meta')) if (m._item) m.textContent = [when(m._item.createdAt), size(m._item.bytes)].filter(Boolean).join(' · '); }, 30000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
})();`;
}
