// Página "Todas as pastas" (/todas) do site dos replays, protegida por senha: um cartão por pasta (as subpastas de
// cada projeto do Drive), com capa e quantos replays tem. O ⋮ de cada cartão copia o link da pasta, renomeia ou
// exclui — só aqui; quem abre o link da pasta (/?p=<id>) só assiste. Mesmo visual (CSS de page.mjs).
import { CSS } from './page.mjs';

const MASTER_CSS = `
  .brand { text-decoration: none; color: inherit; }
  .project { display: block; min-width: 0; text-decoration: none; color: inherit; border-radius: calc(var(--radius) + 4px); outline: none; }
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
  .notice { margin: 0 0 18px; padding: 12px 16px; border-radius: 12px; background: var(--surface); box-shadow: inset 0 0 0 1px #fca5a5; color: #fca5a5; font-size: 14px; overflow-wrap: anywhere; }
  .notice[hidden] { display: none; }
  .meta-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }
  .meta-row .meta { min-width: 0; }
  .views { flex: none; margin-top: 3px; display: inline-flex; align-items: center; gap: 5px; color: var(--muted); font-size: 13px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .views svg { width: 15px; height: 15px; }
  .notice.soft { color: var(--muted); box-shadow: inset 0 0 0 1px var(--line); }
  .card-wrap { position: relative; min-width: 0; }
  .dots { position: absolute; top: 8px; right: 8px; z-index: 3; width: 34px; height: 34px; display: grid; place-items: center; border: 0; border-radius: 10px; background: rgba(0,0,0,.65); color: #fff; cursor: pointer; }
  .dots svg { width: 20px; height: 20px; }
  .dots:hover, .dots[aria-expanded="true"] { background: var(--accent); }
  .menu { position: absolute; top: 46px; right: 8px; z-index: 4; min-width: 190px; padding: 6px; border-radius: 12px; background: var(--surface); box-shadow: 0 0 0 1px var(--line), 0 16px 40px rgba(0,0,0,.5); display: flex; flex-direction: column; }
  .menu[hidden] { display: none; }
  .menu button { all: unset; padding: 10px 12px; border-radius: 8px; cursor: pointer; font-size: 14px; }
  .menu button:hover, .menu button:focus-visible { background: var(--surface-2); }
  .menu .danger { color: #fca5a5; }
  .login { grid-column: 1 / -1; max-width: 360px; margin: 40px auto; display: flex; flex-direction: column; gap: 10px; text-align: center; }
  .login input { height: 44px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--line); background: var(--surface); color: var(--text); font: inherit; }
  .login button { height: 44px; border: 0; border-radius: 12px; background: var(--accent); color: #fff; font: inherit; font-weight: 700; cursor: pointer; }
  .login .err { color: #fca5a5; font-size: 13px; min-height: 1em; }
  .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 10; padding: 10px 16px; border-radius: 12px; background: var(--surface); box-shadow: 0 0 0 1px var(--line), 0 12px 30px rgba(0,0,0,.5); font-size: 14px; }
`;

const LOGO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 2v20M2 12h20M5.2 4.8c3.6 3.9 3.6 10.5 0 14.4M18.8 4.8c-3.6 3.9-3.6 10.5 0 14.4"/></svg>';
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function masterHtml({ siteName }) {
  return `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="theme-color" content="#09090b">
<meta name="robots" content="noindex">
<title>Todas as pastas · ${esc(siteName)}</title>
<style>${CSS}${MASTER_CSS}</style>
</head>
<body>
<header class="top"><div class="top-in">
  <a class="brand" href="/todas"><span class="mark" aria-hidden="true">${LOGO}</span><div class="brand-text"><h1>Todas as pastas</h1><p id="sub">Carregando…</p></div></a>
  <div class="tools">
    <label class="search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input id="busca" type="search" placeholder="Buscar pasta" aria-label="Buscar pasta" autocomplete="off"></label>
  </div>
</div></header>
<main>
  <p class="notice" id="aviso" role="alert" hidden></p>
  <p class="notice soft" id="aviso-contador" hidden>O contador de aberturas zera a cada atualização do site. Para guardar: Easypanel › serviço do replay › Montagens › Adicionar volume, caminho /data, e Deploy.</p>
  <h2 class="section-title" id="secao"></h2>
  <section class="grid" id="lista" aria-live="polite"></section>
</main>
<script src="/todas.js"></script>
</body>
</html>`;
}

export function masterScript() {
  return `(() => {
  const $ = (id) => document.getElementById(id);
  const list = $('lista'), sub = $('sub'), search = $('busca'), section = $('secao');
  let data = null, shown = '';
  const SVG = {
    folder: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7.5A1.5 1.5 0 0 1 4.5 6H9l2 2h8.5A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5z"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    dots: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>',
    eye: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>',
    alert: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/></svg>',
  };
  const el = (tag, attrs, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== null && v !== undefined && v !== false) e.setAttribute(k, v === true ? '' : v);
    for (const k of kids) if (k !== null && k !== undefined) e.append(k);
    return e;
  };
  const icon = (n) => { const s = document.createElement('span'); s.innerHTML = SVG[n]; return s.firstChild; };
  const size = (b) => !b ? '' : b >= 1073741824 ? (b / 1073741824).toFixed(1).replace('.', ',') + ' GB' : b >= 1048576 ? (b / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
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
  const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const state = (kind, iconName, strong, small) => el('div', { class: 'state' + (kind ? ' ' + kind : ''), style: 'grid-column: 1 / -1' }, icon(iconName), el('strong', null, strong), small ? el('span', null, small) : null);

  const card = (p) => {
    const thumb = el('div', { class: 'thumb' });
    const empty = () => el('div', { class: 'empty' }, icon('folder'));
    if (p.cover) {
      // Capa = miniatura do Drive (rápida); sem miniatura ainda, o 1º quadro do vídeo; senão, o ícone da pasta.
      const id = decodeURIComponent(String(p.cover).split('/d/')[1] || '');
      const video = () => {
        const v = el('video', { preload: 'metadata', muted: true, playsinline: true, src: p.cover + '#t=0.5' });
        v.addEventListener('error', () => v.replaceWith(empty()), { once: true });
        thumb.prepend(v);
      };
      if (id) {
        const img = el('img', { class: 'poster', alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer', src: 'https://lh3.googleusercontent.com/d/' + encodeURIComponent(id) + '=w480-h270' });
        img.addEventListener('error', () => { img.remove(); video(); }, { once: true });
        thumb.append(img);
      } else video();
    } else thumb.append(empty());
    thumb.append(el('div', { class: 'shade' }), el('span', { class: 'count' }, plural(p.videos, 'replay', 'replays')));
    if (p.latest) thumb.append(el('span', { class: 'tag tag-new' }, 'MAIS RECENTE'));
    // Embaixo do nome, numa linha só: data/hora de criação e quantos replays tem em cada pasta.
    const counts = p.groups.map((g) => g.n + ' ' + g.name.toLowerCase()).join(' · ');
    const meta = el('p', { class: 'meta' }, [when(p.createdAt), p.videos ? counts : 'sem replays ainda', p.error ? 'erro ao ler' : ''].filter(Boolean).join(' · '));
    const views = el('span', { class: 'views', 'data-views': p.id }, icon('eye'), el('span', null, ''));
    const link = el('a', { class: 'project', href: linkOf(p), title: p.name }, thumb, el('div', { class: 'info' }, el('div', { class: 'text' }, el('h3', { class: 'name' }, p.name), el('div', { class: 'meta-row' }, meta, views))));
    // ⋮: copiar link, renomear e excluir — só nesta página (quem abre o link da pasta só assiste)
    const dots = el('button', { type: 'button', class: 'dots', 'aria-label': 'Opções de ' + p.name, 'aria-haspopup': 'menu', 'aria-expanded': 'false' }, icon('dots'));
    const item = (label, fn, cls) => { const b = el('button', { type: 'button', role: 'menuitem', class: cls || null }, label); b.addEventListener('click', (e) => { e.preventDefault(); closeMenus(); fn(); }); return b; };
    const menu = el('div', { class: 'menu', role: 'menu', hidden: true },
      item('Copiar link da pasta', () => copyLink(p)),
      item('Renomear pasta', () => renameFolder(p)),
      item('Excluir pasta e conteúdo', () => deleteFolder(p), 'danger'));
    dots.addEventListener('click', (e) => {
      e.preventDefault(); e.stopPropagation();
      const open = menu.hidden;
      closeMenus();
      menu.hidden = !open; dots.setAttribute('aria-expanded', String(open));
    });
    return el('div', { class: 'card-wrap' }, link, dots, menu);
  };
  const closeMenus = () => {
    for (const m of document.querySelectorAll('.menu')) m.hidden = true;
    for (const d of document.querySelectorAll('.dots')) d.setAttribute('aria-expanded', 'false');
  };
  document.addEventListener('click', closeMenus);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });
  const linkOf = (p) => location.origin + '/?p=' + encodeURIComponent(p.id);
  let toastTimer = 0;
  const toast = (text) => {
    let t = document.querySelector('.toast');
    if (!t) { t = el('div', { class: 'toast', role: 'status' }); document.body.append(t); }
    t.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.remove(), 3500);
  };
  /** Erro: fica na tela até fechar (no aviso rápido não dava tempo de ler). Senha errada já aparece no formulário. */
  const fail = (e) => { if (!document.querySelector('.login')) window.alert(String((e && e.message) || e)); };
  const copyLink = async (p) => {
    const url = linkOf(p);
    try { await navigator.clipboard.writeText(url); toast('Link copiado: ' + p.name); }
    catch { window.prompt('Copie o link da pasta:', url); }
  };
  // Senha da página: pedida uma vez e guardada neste navegador
  const KEY = 'replays-senha-todas';
  const senha = () => { try { return localStorage.getItem(KEY) || ''; } catch { return ''; } };
  const post = async (path, body) => {
    const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Senha': senha() }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({ ok: false, error: 'Resposta inválida do site.' }));
    if (d.senha) { askPassword('Senha errada. Digite de novo.'); throw new Error(d.error); }
    if (!d.ok) throw new Error(d.error || 'Não deu certo.');
    return d;
  };
  const renameFolder = async (p) => {
    const nome = window.prompt('Novo nome da pasta:', p.name);
    if (nome === null || !nome.trim() || nome.trim() === p.name) return;
    try {
      const d = await post('/pasta/renomear', { id: p.id, nome: nome.trim() });
      toast('Pasta renomeada');
      if (data) { data = data.map((x) => x.id === p.id ? { ...x, name: d.name } : x); render(); }
      load();
    }
    catch (e) { fail(e); }
  };
  const deleteFolder = async (p) => {
    if (!window.confirm('Excluir a pasta "' + p.name + '" e todos os ' + plural(p.videos, 'replay', 'replays') + ' dela?\\n\\nO link desta pasta para de funcionar.')) return;
    try {
      const d = await post('/pasta/excluir', { id: p.id });
      toast(d.trashed ? 'Pasta enviada para a lixeira do Drive' : 'Pasta excluída do site (no Drive ela ficou como "[excluída] ' + p.name + '"; apague lá quando quiser)');
      if (data) { data = data.filter((x) => x.id !== p.id); render(); }
      load();
    } catch (e) { fail(e); }
  };
  const askPassword = (msg) => {
    const input = el('input', { type: 'password', placeholder: 'Senha', autocomplete: 'current-password', 'aria-label': 'Senha' });
    const err = el('p', { class: 'err' }, msg || '');
    const form = el('form', { class: 'login' }, el('strong', null, 'Página restrita'), el('span', null, 'Digite a senha para ver todas as pastas.'), input, el('button', { type: 'submit' }, 'Entrar'), err);
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      try { localStorage.setItem(KEY, input.value); } catch { /* sem armazenamento: vale até recarregar */ }
      data = null; shown = '';
      load();
    });
    sub.textContent = 'Restrita';
    section.textContent = '';
    list.replaceChildren(form);
    input.focus();
  };
  // Contador: troca só o número, sem redesenhar os cartões
  const showViews = () => {
    for (const v of document.querySelectorAll('[data-views]')) {
      const p = data.find((x) => x.id === v.dataset.views);
      if (!p) continue;
      v.lastChild.textContent = (p.visitors || 0).toLocaleString('pt-BR');
      v.title = 'Aberta por ' + plural(p.visitors || 0, 'IP diferente', 'IPs diferentes');
      v.setAttribute('aria-label', v.title);
    }
  };
  const render = () => { draw(); showViews(); };
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const all = data;
    const items = all.filter((p) => !q || p.name.toLowerCase().includes(q));
    sub.textContent = plural(all.length, 'pasta', 'pastas') + ' · ' + plural(all.reduce((s, p) => s + p.videos, 0), 'replay', 'replays');
    const key = JSON.stringify([q, items.map((p) => ({ ...p, visitors: 0 }))]);
    if (key === shown) return;
    shown = key;
    section.textContent = items.length ? 'Pastas salvas no Drive' : '';
    if (!all.length) list.replaceChildren(state('', 'folder', 'Nenhuma pasta ainda', 'As pastas aparecem aqui quando há replays no Drive.'));
    else if (!items.length) list.replaceChildren(state('', 'search', 'Nada encontrado', 'Tente outro nome.'));
    else list.replaceChildren(...items.map(card));
  };
  // Só vale a resposta do último pedido (uma antiga não desfaz na tela o que acabou de ser renomeado/excluído)
  let last = 0, busy = false;
  const load = async () => {
    const mine = ++last;
    busy = true;
    try {
      if (!senha()) return askPassword();
      const d = await fetch('/transmissoes', { cache: 'no-store', headers: { 'X-Senha': senha() }, signal: AbortSignal.timeout(60000) }).then((r) => r.json());
      if (mine !== last) return;
      if (d.senha) { data = null; return askPassword('Senha errada.'); }
      if (!d.available) throw new Error(d.error || 'Indisponível no momento.');
      data = d.projects;
      $('aviso-contador').hidden = d.visitsPersist !== false;
      $('aviso').hidden = !d.editProblem;
      $('aviso').textContent = d.editProblem ? 'Renomear e excluir não vão funcionar: ' + d.editProblem : '';
      render();
    } catch (e) {
      if (data || mine !== last) return;
      sub.textContent = 'Indisponível';
      list.replaceChildren(state('error', 'alert', 'Não deu para carregar as transmissões', String((e && e.message) || e)));
    } finally {
      if (mine === last) busy = false;
    }
  };
  list.replaceChildren(...Array.from({ length: 6 }, () => el('div', { class: 'skeleton' }, el('div', { class: 'thumb' }), el('div', { class: 'bar' }), el('div', { class: 'bar' }))));
  search.addEventListener('input', () => { shown = ''; if (data) render(); });
  load();
  // Atualiza sozinho a cada 5 s com a página à vista (e na hora ao voltar para ela), menos com um menu aberto ou na
  // tela da senha. Só redesenha se algo mudou.
  const quiet = () => document.querySelector('.menu:not([hidden])') || document.querySelector('.login');
  setInterval(() => { if (!busy && !document.hidden && !quiet()) load(); }, 5000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !busy && !quiet()) load(); });
})();`;
}
