// Página pública dos replays (replay.maisbasquete.com.br).
//
// Lê a pasta principal de replays do Google Drive (pasta principal › projetos › PASTAS, ex.: REPLAYS › Projeto ›
// "Círculo Militar X Santo André"). Cada pasta (o 2º nível) tem um link próprio, /?p=<id>, e quem recebe o link vê
// só aquela pasta. Sem link (/) a página fica em branco. A lista de todas as pastas, com copiar link, renomear e
// excluir, fica em /todas, protegida por senha. Sem dependências: Node 20+ (fetch nativo).
//
// Variáveis de ambiente:
//   DRIVE_FOLDER_ID   id da pasta principal no Drive (compartilhada como "Qualquer pessoa com o link: leitor")
//   GOOGLE_API_KEY    chave de API do Google Cloud com a Google Drive API ativada (só lê arquivos públicos)
//   ADMIN_PASSWORD    senha da página /todas (sem ela vale a EDIT_PASSWORD; sem nenhuma, /todas não abre)
//   DATA_DIR          onde fica o contador de aberturas (padrão /data; no Easypanel, um volume)
//   PORT              porta (padrão 80)
import http from 'node:http';
import { Readable } from 'node:stream';
import { pageHtml, pageScript } from './page.mjs';
import { masterHtml, masterScript } from './master.mjs';
import { adminEnabled, checkAdmin, cleanFileName, editEnabled, editProblem, readJson, renameFile, trashFile } from './drive-edit.mjs';
import { clientIp, countVisit, isInternal, visitors, visitsPersist } from './visits.mjs';

const ROOT = process.env.DRIVE_FOLDER_ID ?? '';
const KEY = process.env.GOOGLE_API_KEY ?? '';
const PORT = Number(process.env.PORT || 80);
const API = process.env.DRIVE_API_BASE || 'https://www.googleapis.com/drive/v3'; // DRIVE_API_BASE: só para testes
const FOLDER = 'application/vnd.google-apps.folder';
const ID_RE = /^[\w-]{10,128}$/;
const CACHE_MS = 10_000;
/** Pasta "excluída" pelo site quando o Google não deixa mandar para a lixeira: fica escondida (apagar no Drive). */
const HIDDEN_PREFIX = '[excluída] ';
const visible = (f) => !String(f.name ?? '').startsWith(HIDDEN_PREFIX);

if (!ROOT || !KEY) console.warn('[replay-site] Falta DRIVE_FOLDER_ID e/ou GOOGLE_API_KEY: a página vai mostrar o erro.');

/**
 * O que acabou de ser mudado por /todas. O Drive às vezes demora a mostrar a mudança na listagem: por 1 minuto vale o
 * que foi feito aqui (senão a pasta excluída voltava a aparecer, ou com o nome antigo).
 */
const recentEdits = new Map(); // id -> { name (null = excluída), until }
const remember = (id, name) => recentEdits.set(id, { name, until: Date.now() + 60_000 });
function withEdits(list) {
  for (const [id, e] of recentEdits) if (Date.now() > e.until) recentEdits.delete(id);
  return list
    .filter((f) => recentEdits.get(f.id)?.name !== null)
    .map((f) => (recentEdits.has(f.id) ? { ...f, name: recentEdits.get(f.id).name } : f));
}

/** Arquivos de uma pasta (só o que é público: a chave de API não enxerga o resto). */
async function children(parent, order = 'createdTime desc') {
  if (!ROOT || !KEY) throw new Error('Site sem configuração: falta DRIVE_FOLDER_ID e/ou GOOGLE_API_KEY no Easypanel.');
  const q = `'${parent}' in parents and trashed=false`;
  const params = new URLSearchParams({
    q,
    key: KEY,
    orderBy: order,
    pageSize: '1000',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    fields: 'files(id,name,mimeType,size,createdTime,videoMediaMetadata(durationMillis))',
  });
  const res = await fetch(`${API}/files?${params}`, { signal: AbortSignal.timeout(15_000) });
  if (!res.ok) {
    const detail = (await res.text()).slice(0, 300);
    if (/API key not valid|API_KEY_INVALID/i.test(detail)) throw new Error('Chave do Google (GOOGLE_API_KEY) inválida.');
    if (/has not been used|SERVICE_DISABLED|accessNotConfigured/i.test(detail)) throw new Error('A Google Drive API está desativada no projeto da chave: ative em APIs e serviços › Biblioteca › Google Drive API.');
    if (res.status === 404 || res.status === 403) throw new Error(`Pasta do Drive sem acesso público (${res.status}). Compartilhe a pasta como "Qualquer pessoa com o link".`);
    throw new Error(`Google Drive ${res.status}: ${detail}`);
  }
  return withEdits((await res.json()).files ?? []);
}

const isVideo = (f) => typeof f.mimeType === 'string' && f.mimeType.startsWith('video/');
// Vídeos: o link público de download do Drive (drive.usercontent.google.com, sem chave) funciona como download,
// mas o Google recusa (403) quando é aberto num <video> de outro site. Então:
//  - prévia: /d/<id>, este servidor busca no Drive como download comum e repassa (com Range: avançar/voltar);
//    se mesmo assim falhar, a página troca para o player oficial do Drive embutido (/file/d/<id>/preview);
//  - Baixar: direto no Drive (já vem com o nome do arquivo).
// O download pela API com chave (alt=media) foi abandonado: o Google bloqueia ("automated queries", 403).
const USERCONTENT = 'https://drive.usercontent.google.com/download';
const driveDownload = (id) => `${USERCONTENT}?id=${encodeURIComponent(id)}&export=download`;
const mediaUrl = (id) => `/d/${encodeURIComponent(id)}`;
const downloadUrl = driveDownload;
const video = (f) => ({
  id: f.id,
  file: f.name,
  src: mediaUrl(f.id),
  download: downloadUrl(f.id),
  // Sem extensão e sem a data/hora que o Estúdio colocava no nome (" · 18-11-2026 23-01-49"): ela já aparece embaixo
  name: f.name.replace(/\.(mp4|mov|m4v|webm)$/i, '').replace(/\s*·\s*\d{1,2}-\d{1,2}-\d{2,4}\s+\d{1,2}-\d{2}(-\d{2})?$/, ''),
  bytes: Number(f.size ?? 0),
  createdAt: f.createdTime ? Date.parse(f.createdTime) : 0,
  seconds: f.videoMediaMetadata?.durationMillis ? Number(f.videoMediaMetadata.durationMillis) / 1000 : null,
});

// ─── Cache (o Drive é consultado no máximo a cada 10 s, não a cada visitante) ───────────────────────────────
let projectsCache = { at: 0, value: null };
const listingCache = new Map(); // projectId -> { at, value }
/** Vídeos que podem passar pelo servidor: só os das pastas listadas (não vira passagem para qualquer arquivo). */
const knownVideos = new Set();
/** Nome do arquivo de cada vídeo listado (para manter a extensão ao renomear). */
const videoFiles = new Map();

async function projects() {
  if (projectsCache.value && Date.now() - projectsCache.at < CACHE_MS) return projectsCache.value;
  const value = (await children(ROOT)).filter((f) => f.mimeType === FOLDER && visible(f)).map((f) => ({ id: f.id, name: f.name, createdAt: Date.parse(f.createdTime ?? '') || 0 }));
  projectsCache = { at: Date.now(), value };
  return value;
}

/**
 * As PASTAS do site, mais nova primeiro: a de cada projeto (é o link que o Estúdio dá, e onde ficam os replays
 * enviados pela pasta "drive") e as subpastas dela. Todas têm link próprio; em /todas o projeto só aparece se tiver
 * vídeos soltos (os das subpastas já aparecem nelas).
 */
let foldersCache = { at: 0, value: null };
async function folders() {
  if (foldersCache.value && Date.now() - foldersCache.at < CACHE_MS) return foldersCache.value;
  const out = [];
  for (const p of await projects()) {
    const inside = await children(p.id);
    const subs = inside.filter((x) => x.mimeType === FOLDER && visible(x));
    out.push({ ...p, project: p.name, top: true, subs: subs.length, loose: inside.some(isVideo) });
    for (const f of subs) {
      out.push({ id: f.id, name: f.name, createdAt: Date.parse(f.createdTime ?? '') || 0, project: p.name, projectId: p.id });
    }
  }
  out.sort((a, b) => b.createdAt - a.createdAt);
  foldersCache = { at: Date.now(), value: out };
  return out;
}
const forgetFolders = () => { foldersCache = { at: 0, value: null }; projectsCache = { at: 0, value: null }; listingCache.clear(); };

/** Vídeos de UMA pasta: os de dentro dela e, se ela tiver subpastas, agrupados por subpasta. */
async function listing(folderId) {
  const cached = listingCache.get(folderId);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const folder = (await folders()).find((f) => f.id === folderId);
  if (!folder) return null;
  const top = await children(folder.id);
  const groups = [];
  for (const sub of top.filter((f) => f.mimeType === FOLDER && visible(f)).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))) {
    groups.push({ name: sub.name, videos: (await children(sub.id)).filter(isVideo).map(video) });
  }
  groups.push({ name: null, videos: top.filter(isVideo).map(video) });
  for (const g of groups) for (const v of g.videos) { knownVideos.add(v.id); videoFiles.set(v.id, v.file); }
  const value = { project: folder.name, projectId: folder.id, groups };
  listingCache.set(folderId, { at: Date.now(), value });
  return value;
}

/** Várias abas pedindo ao mesmo tempo: uma consulta só ao Drive. */
let overviewRunning = null;
async function overview() {
  overviewRunning ??= readOverview().finally(() => { overviewRunning = null; });
  // O link do projeto mostra também as subpastas: quem abriu por ele conta nelas (o mesmo IP, uma vez só)
  return withEdits(await overviewRunning).filter(visible).map((p) => ({ ...p, visitors: visitors(p.id, ...(p.projectId ? [p.projectId] : [])) }));
}

/** Resumo de cada transmissão para a página "Todas" (/todas): contagem por pasta, tamanho e capa. */
async function readOverview() {
  const list = (await folders()).filter((f) => !f.top || f.loose);
  const out = new Array(list.length);
  let next = 0;
  // 4 de cada vez: rápido sem estourar a cota do Drive quando há muitas transmissões.
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      const p = list[i];
      try {
        const l = await listing(p.id);
        // Projeto: conta só os vídeos soltos (os das subpastas têm o próprio cartão).
        const groups = p.top ? l.groups.filter((g) => g.name === null) : l.groups;
        const all = groups.flatMap((g) => g.videos);
        const newest = all.reduce((a, b) => (!a || b.createdAt > a.createdAt ? b : a), null);
        out[i] = {
          id: p.id, projectId: p.projectId, name: p.name, project: p.project, createdAt: p.createdAt, latest: i === 0,
          groups: groups.filter((g) => g.videos.length).map((g) => ({ name: g.name ?? 'Fora de pasta', n: g.videos.length })),
          videos: all.length,
          bytes: all.reduce((s, v) => s + v.bytes, 0),
          lastAt: newest ? newest.createdAt : p.createdAt,
          cover: newest ? newest.src : null,
        };
      } catch (e) {
        out[i] = { id: p.id, projectId: p.projectId, name: p.name, project: p.project, createdAt: p.createdAt, latest: i === 0, groups: [], videos: 0, bytes: 0, lastAt: p.createdAt, cover: null, error: e instanceof Error ? e.message : String(e) };
      }
    }
  }));
  return out;
}

// ─── HTTP ───────────────────────────────────────────────────────────────────────────────────────────────────
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

const json = (res, status, body) => {
  res.writeHead(status, { ...SECURITY, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

const downloadName = (name) => ({
  ascii: `${name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'replay'}.mp4`,
  utf8: encodeURIComponent(`${name.slice(0, 100)}.mp4`),
});

async function streamVideo(req, res, url, id) {
  if (!knownVideos.has(id)) {
    // Recarrega as listagens recentes antes de recusar (vídeo novo que ainda não estava no cache)
    try {
      const list = await folders();
      for (const p of list.slice(0, 3)) {
        listingCache.delete(p.id);
        await listing(p.id);
      }
    } catch {
      /* segue para o 404 */
    }
    if (!knownVideos.has(id)) return void res.writeHead(404, { ...SECURITY, 'X-Motivo': 'video-fora-da-pasta' }).end();
  }
  const range = typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/.test(req.headers.range) ? req.headers.range : undefined;
  const upstream = await fetch(driveDownload(id), {
    headers: { ...(range ? { Range: range } : {}), 'User-Agent': 'Mozilla/5.0 (replay.maisbasquete.com.br)' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!upstream.ok || !upstream.body) {
    const detail = (await upstream.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
    console.error(`[replay-site] Drive recusou o vídeo ${id}: ${upstream.status} ${detail}`);
    return void res.writeHead(upstream.status === 416 ? 416 : 404, { ...SECURITY, 'X-Motivo': `drive-${upstream.status}` }).end();
  }
  const headers = { ...SECURITY, 'Content-Type': upstream.headers.get('content-type') ?? 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=3600' };
  for (const h of ['content-length', 'content-range']) {
    const v = upstream.headers.get(h);
    if (v) headers[h] = v;
  }
  if (url.searchParams.get('baixar') === '1') {
    const n = downloadName(url.searchParams.get('nome')?.slice(0, 120) || 'replay');
    headers['Content-Disposition'] = `attachment; filename="${n.ascii}"; filename*=UTF-8''${n.utf8}`;
  }
  res.writeHead(upstream.status, headers);
  if (req.method === 'HEAD') {
    res.end();
    void upstream.body.cancel().catch(() => undefined);
    return;
  }
  const stream = Readable.fromWeb(upstream.body);
  stream.on('error', () => res.destroy());
  req.on('close', () => stream.destroy());
  stream.pipe(res);
}

export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;
    if (req.method === 'POST' && path === '/pasta/renomear') return void (await folderAction(req, res, 'renomear'));
    if (req.method === 'POST' && path === '/pasta/excluir') return void (await folderAction(req, res, 'excluir'));
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405, SECURITY).end();
    if (path === '/' || path === '/index.html') {
      res.writeHead(200, {
        ...SECURITY,
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; media-src 'self'; frame-src https://drive.google.com; img-src 'self' data: https://lh3.googleusercontent.com https://*.googleusercontent.com",
      });
      // Só com o link de uma pasta (/?p=<id>) aparece alguma coisa, e só aquela pasta. Sem link: página em branco.
      const single = url.searchParams.has('p') || url.searchParams.has('projeto');
      return void res.end(single ? HTML_SINGLE : BLANK_HTML);
    }
    if (path === '/todas' || path === '/todas/') {
      res.writeHead(200, {
        ...SECURITY,
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; media-src 'self'; img-src 'self' data: https://lh3.googleusercontent.com https://*.googleusercontent.com",
      });
      return void res.end(MASTER_HTML);
    }
    if (path === '/todas.js') {
      res.writeHead(200, { ...SECURITY, 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return void res.end(MASTER_SCRIPT);
    }
    if (path === '/transmissoes') {
      // Lista de TODAS as pastas: só com a senha da página /todas
      if (!adminEnabled) return json(res, 200, { available: false, error: 'Falta configurar a senha da página (ADMIN_PASSWORD) no Easypanel.' });
      if (!checkAdmin(req.headers['x-senha'])) {
        await new Promise((r) => setTimeout(r, 1000));
        return json(res, 401, { available: false, senha: true, error: 'Senha errada.' });
      }
      const [problem, projects] = await Promise.all([editProblem(ROOT), overview()]);
      return json(res, 200, { available: true, edit: editEnabled && !problem, editProblem: problem, visitsPersist, projects });
    }
    if (path === '/app.js') {
      res.writeHead(200, { ...SECURITY, 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return void res.end(SCRIPT);
    }
    if (path === '/saude') return json(res, 200, { ok: true, ip: isInternal(clientIp(req)) ? 'interno' : 'visitante' });
    if (path === '/drive') {
      // Só a pasta do link. Sem link, ou link de pasta que não existe (mais), não mostra nada — nunca "a mais recente".
      const wanted = url.searchParams.get('p') ?? url.searchParams.get('projeto');
      if (!wanted || !ID_RE.test(wanted)) return json(res, 200, { available: false, error: 'Abra pelo link da pasta.' });
      let list = await folders();
      // Pasta nova (acabou de ser criada): busca a lista de novo em vez de esperar o cache
      if (!list.some((p) => p.id === wanted) && Date.now() - foldersCache.at > 2000) {
        forgetFolders();
        list = await folders();
      }
      if (!list.some((p) => p.id === wanted)) return json(res, 200, { available: false, error: 'Esta pasta não existe mais ou o link está errado.' });
      // Conta aqui (e não ao entregar a página): as prévias de link do WhatsApp etc. não chegam até este pedido
      if (req.method === 'GET') countVisit(wanted, clientIp(req));
      // edit: false — quem vem pelo link não renomeia nem exclui nada (isso só em /todas)
      return json(res, 200, { available: true, edit: false, ...(await listing(wanted)) });
    }
    const m = /^\/d\/([\w-]{10,128})$/.exec(path);
    if (m) return void (await streamVideo(req, res, url, m[1]));
    res.writeHead(404, SECURITY).end();
  } catch (e) {
    console.error('[replay-site]', e);
    if (res.headersSent) return void res.destroy();
    // 200 com o motivo: o proxy do Easypanel troca respostas 5xx por uma página genérica dele (o motivo sumia)
    json(res, 200, { available: false, error: e instanceof Error ? e.message : String(e) });
  }
});

/**
 * Ações da página /todas numa pasta: renomear ou excluir. Pedem a senha da página e só valem para pastas listadas.
 * Excluir manda a pasta (com o conteúdo) para a lixeira do Drive; se o Google não deixar (a conta de serviço não é
 * a dona), a pasta é renomeada para "[excluída] …" e some do site — apagar de vez fica para o Drive.
 */
async function folderAction(req, res, action) {
  if (!adminEnabled) return json(res, 403, { ok: false, error: 'Falta configurar a senha da página (ADMIN_PASSWORD).' });
  const body = await readJson(req).catch(() => null);
  if (!checkAdmin(req.headers['x-senha'])) {
    await new Promise((r) => setTimeout(r, 1000));
    return json(res, 401, { ok: false, senha: true, error: 'Senha errada.' });
  }
  if (!editEnabled) return json(res, 200, { ok: false, error: 'Para renomear e excluir, configure a conta de serviço (GOOGLE_SERVICE_ACCOUNT) no Easypanel e compartilhe a pasta do Drive com ela como Editor.' });
  const id = typeof body?.id === 'string' && ID_RE.test(body.id) ? body.id : null;
  const folder = id ? (await folders()).find((f) => f.id === id) : null;
  if (!folder) return json(res, 404, { ok: false, error: 'Pasta não encontrada.' });
  try {
    if (action === 'renomear') {
      const name = cleanFileName(body.nome, '');
      if (!name) return json(res, 400, { ok: false, error: 'Digite um nome.' });
      const saved = await renameFile(id, name);
      remember(id, saved);
      forgetFolders();
      return json(res, 200, { ok: true, name: saved });
    }
    // Excluir o projeto levaria junto as pastas dos outros cartões.
    if (folder.subs) return json(res, 200, { ok: false, error: 'Esta pasta tem outras pastas dentro. Exclua primeiro as de dentro.' });
    if (await trashFile(id)) {
      remember(id, null);
      forgetFolders();
      return json(res, 200, { ok: true, trashed: true });
    }
    await renameFile(id, HIDDEN_PREFIX + folder.name);
    remember(id, null);
    forgetFolders();
    return json(res, 200, { ok: true, trashed: false });
  } catch (e) {
    return json(res, 200, { ok: false, error: e instanceof Error ? e.message : String(e) });
  }
}

if (process.env.NODE_ENV !== 'test') server.listen(PORT, () => console.log(`[replay-site] na porta ${PORT}`));

// ─── Página (visual em page.mjs, o mesmo do link Wi‑Fi do Estúdio) ───────────────────────────────────────────
/** Sem link de pasta: página em branco (nada é listado nem aparece). */
const BLANK_HTML = '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Replays</title></head><body style="margin:0;background:#09090b"></body></html>';
const HTML_SINGLE = pageHtml({ title: 'Replays', siteName: 'Mais Basquete', picker: false });
const SCRIPT = pageScript({ mode: 'site', title: 'Replays', siteName: 'Mais Basquete' });
const MASTER_HTML = masterHtml({ siteName: 'Mais Basquete' });
const MASTER_SCRIPT = masterScript();
