// Site dos vídeos do Cortes do Jogo.
//
// Lê a pasta do Google Drive escolhida no app (Configurações › Google Drive › Pasta no Drive). Dentro dela o app
// cria uma pasta por projeto, e dentro de cada projeto JOGO_COMPLETO, CESTAS e JOGADAS.
//
//   /                 página master: todos os projetos
//   /p/<id ou nome>   página de um projeto (o app abre pelo nome da pasta)
//
// Sem dependências: Node 20+ (fetch nativo). Mesmo esquema do site de replays do Estúdio ao Vivo.
//
// Variáveis de ambiente:
//   DRIVE_FOLDER_ID   id da pasta escolhida no app (aberta como "Qualquer pessoa com o link: leitor")
//   GOOGLE_API_KEY    chave de API do Google Cloud com a Google Drive API ativada (só lê arquivos públicos)
//   SITE_NAME         nome no topo (padrão "Cortes do Jogo")
//   PORT              porta (padrão 80)
import http from 'node:http';
import { Readable } from 'node:stream';
import { pageHtml, pageScript } from './page.mjs';
import { checkPassword, cleanFileName, editEnabled, readJson, renameFile } from './drive-edit.mjs';

const ROOT = process.env.DRIVE_FOLDER_ID ?? '';
const KEY = process.env.GOOGLE_API_KEY ?? '';
const PORT = Number(process.env.PORT || 80);
const SITE_NAME = process.env.SITE_NAME || 'Cortes do Jogo';
const API = process.env.DRIVE_API_BASE || 'https://www.googleapis.com/drive/v3'; // DRIVE_API_BASE: só para testes
const USERCONTENT = process.env.DRIVE_DOWNLOAD_BASE || 'https://drive.usercontent.google.com/download'; // idem
const FOLDER = 'application/vnd.google-apps.folder';
const ID_RE = /^[\w-]{10,128}$/;
const CACHE_MS = 15_000;

/** As pastas que o app cria em cada projeto, na ordem em que aparecem. */
const CATEGORIES = [
  { folder: 'JOGO_COMPLETO', label: 'Jogo completo', prefix: 'JOGO_COMPLETO' },
  { folder: 'CESTAS', label: 'Cestas', prefix: 'CESTA' },
  { folder: 'JOGADAS', label: 'Jogadas', prefix: 'JOGADA' },
];

if (!ROOT || !KEY) console.warn('[cortes-site] Falta DRIVE_FOLDER_ID e/ou GOOGLE_API_KEY: a página vai mostrar o erro.');

/** Itens de uma pasta (só o que é público: a chave de API não enxerga o resto). */
async function children(parent, order = 'createdTime desc') {
  if (!ROOT || !KEY) throw new Error('Site sem configuração: falta DRIVE_FOLDER_ID e/ou GOOGLE_API_KEY.');
  const out = [];
  let pageToken = '';
  do {
    const params = new URLSearchParams({
      q: `'${parent}' in parents and trashed=false`,
      key: KEY,
      orderBy: order,
      pageSize: '1000',
      supportsAllDrives: 'true',
      includeItemsFromAllDrives: 'true',
      fields: 'nextPageToken,files(id,name,mimeType,size,createdTime,modifiedTime,videoMediaMetadata(durationMillis))',
      ...(pageToken ? { pageToken } : {}),
    });
    const res = await fetch(`${API}/files?${params}`, { signal: AbortSignal.timeout(15_000) });
    if (!res.ok) {
      const detail = (await res.text()).slice(0, 300);
      if (/API key not valid|API_KEY_INVALID/i.test(detail)) throw new Error('Chave do Google (GOOGLE_API_KEY) inválida.');
      if (/has not been used|SERVICE_DISABLED|accessNotConfigured/i.test(detail)) throw new Error('A Google Drive API está desativada no projeto da chave: ative em APIs e serviços › Biblioteca › Google Drive API.');
      if (res.status === 404 || res.status === 403) throw new Error(`Pasta do Drive sem acesso público (${res.status}). No app: Configurações › Google Drive › "Abrir para o site".`);
      throw new Error(`Google Drive ${res.status}: ${detail}`);
    }
    const body = await res.json();
    out.push(...(body.files ?? []));
    pageToken = body.nextPageToken ?? '';
  } while (pageToken);
  return out;
}

const isVideo = (f) => typeof f.mimeType === 'string' && f.mimeType.startsWith('video/');

const STAMP = /^(JOGO_COMPLETO|CESTA|JOGADA)_(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})(?:_(\d+))?$/;

/**
 * "CESTA_20261126_191000_2" → "Cesta (2)". A data e a hora aparecem embaixo do nome (recordedAt), não no nome.
 * Nome trocado no app ou no site fica como está.
 */
export function prettyName(file) {
  const base = file.replace(/\.(mp4|mov|m4v|webm)$/i, '');
  const m = STAMP.exec(base);
  if (!m) return base;
  const label = { JOGO_COMPLETO: 'Jogo completo', CESTA: 'Cesta', JOGADA: 'Jogada' }[m[1]];
  return `${label}${m[8] ? ` (${m[8]})` : ''}`;
}

/** Hora em que o celular gravou, pelo nome do arquivo (horário de Brasília); null se o nome foi trocado. */
export function recordedAt(file) {
  const m = STAMP.exec(file.replace(/\.(mp4|mov|m4v|webm)$/i, ''));
  return m ? Date.parse(`${m[2]}-${m[3]}-${m[4]}T${m[5]}:${m[6]}:${m[7]}-03:00`) || null : null;
}

// Vídeos: o link público de download do Drive funciona como download, mas o Google recusa (403) quando é aberto
// num <video> de outro site. Então a prévia passa por este servidor (/d/<id>, com Range) e, se mesmo assim falhar,
// a página troca para o player oficial do Drive; "Baixar" vai direto no Drive (já vem com o nome do arquivo).
const driveDownload = (id) => `${USERCONTENT}?id=${encodeURIComponent(id)}&export=download`;
const video = (f) => ({
  id: f.id,
  src: `/d/${encodeURIComponent(f.id)}`,
  download: driveDownload(f.id),
  file: f.name,
  name: prettyName(f.name),
  bytes: Number(f.size ?? 0),
  // Hora da gravação (do nome do arquivo) quando dá; senão, quando o arquivo chegou ao Drive.
  createdAt: recordedAt(f.name) ?? (f.createdTime ? Date.parse(f.createdTime) : 0),
  seconds: f.videoMediaMetadata?.durationMillis ? Number(f.videoMediaMetadata.durationMillis) / 1000 : null,
});

// ─── Cache (o Drive é consultado no máximo a cada 15 s, não a cada visitante) ───────────────────────────────
let projectsCache = { at: 0, value: null };
const listingCache = new Map(); // projectId -> { at, value }
/** Vídeos que podem passar pelo servidor: só os das pastas listadas (não vira passagem para qualquer arquivo). */
const knownVideos = new Set();
/** Nome do arquivo de cada vídeo listado (para manter a extensão ao renomear). */
const videoFiles = new Map();

async function projects(fresh = false) {
  if (!fresh && projectsCache.value && Date.now() - projectsCache.at < CACHE_MS) return projectsCache.value;
  const value = (await children(ROOT)).filter((f) => f.mimeType === FOLDER).map((f) => ({ id: f.id, name: f.name, createdAt: Date.parse(f.createdTime ?? '') || 0 }));
  projectsCache = { at: Date.now(), value };
  return value;
}

/** Projeto pelo id da pasta ou pelo nome (o app abre /p/<nome da pasta>). */
async function findProject(key) {
  const match = (list) => list.find((p) => p.id === key) ?? list.find((p) => p.name === key) ?? list.find((p) => p.name.toLowerCase() === key.toLowerCase());
  let found = match(await projects());
  // Projeto novo (a pasta acabou de ser criada pelo app): busca de novo em vez de esperar o cache.
  if (!found && Date.now() - projectsCache.at > 2000) found = match(await projects(true));
  return found ?? null;
}

async function listing(project) {
  const cached = listingCache.get(project.id);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const top = await children(project.id);
  const folders = top.filter((f) => f.mimeType === FOLDER);
  const rank = (name) => { const i = CATEGORIES.findIndex((c) => c.folder === name); return i < 0 ? 99 : i; };
  folders.sort((a, b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, 'pt-BR'));
  const groups = [];
  for (const folder of folders) {
    const cat = CATEGORIES.find((c) => c.folder === folder.name);
    groups.push({ id: folder.name, name: cat ? cat.label : folder.name, videos: (await children(folder.id)).filter(isVideo).map(video) });
  }
  const loose = top.filter(isVideo).map(video);
  if (loose.length) groups.push({ id: '__sem__', name: 'Fora de pasta', videos: loose });
  for (const g of groups) for (const v of g.videos) { knownVideos.add(v.id); videoFiles.set(v.id, v.file); }
  const value = { project: project.name, projectId: project.id, createdAt: project.createdAt, groups };
  listingCache.set(project.id, { at: Date.now(), value });
  return value;
}

/** Resumo de cada projeto para a página master (contagens, tamanho, último vídeo para a capa). */
async function overview() {
  const list = await projects();
  const out = new Array(list.length);
  let next = 0;
  // 4 de cada vez: rápido sem estourar a cota do Drive quando há muitos projetos.
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      const p = list[i];
      try {
        const l = await listing(p);
        const all = l.groups.flatMap((g) => g.videos);
        const latest = all.reduce((a, b) => (!a || b.createdAt > a.createdAt ? b : a), null);
        out[i] = {
          id: p.id, name: p.name, createdAt: p.createdAt,
          counts: Object.fromEntries(l.groups.map((g) => [g.id, g.videos.length])),
          labels: Object.fromEntries(l.groups.map((g) => [g.id, g.name])),
          videos: all.length,
          bytes: all.reduce((s, v) => s + v.bytes, 0),
          lastAt: latest ? latest.createdAt : p.createdAt,
          cover: latest ? { src: latest.src, id: latest.id } : null,
        };
      } catch (e) {
        out[i] = { id: p.id, name: p.name, createdAt: p.createdAt, counts: {}, labels: {}, videos: 0, bytes: 0, lastAt: p.createdAt, cover: null, error: e instanceof Error ? e.message : String(e) };
      }
    }
  }));
  return out.sort((a, b) => (b.lastAt || 0) - (a.lastAt || 0));
}

// ─── HTTP ───────────────────────────────────────────────────────────────────────────────────────────────────
const SECURITY = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer' };

const json = (res, status, body) => {
  res.writeHead(status, { ...SECURITY, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

async function streamVideo(req, res, id) {
  if (!knownVideos.has(id)) {
    // Vídeo novo que ainda não estava no cache: recarrega as listagens antes de recusar.
    try {
      listingCache.clear();
      await overview();
    } catch {
      /* segue para o 404 */
    }
    if (!knownVideos.has(id)) return void res.writeHead(404, { ...SECURITY, 'X-Motivo': 'video-fora-da-pasta' }).end();
  }
  const range = typeof req.headers.range === 'string' && /^bytes=\d*-\d*$/.test(req.headers.range) ? req.headers.range : undefined;
  const upstream = await fetch(driveDownload(id), {
    headers: { ...(range ? { Range: range } : {}), 'User-Agent': 'Mozilla/5.0 (cortes-site)' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!upstream.ok || !upstream.body) {
    const detail = (await upstream.text().catch(() => '')).replace(/\s+/g, ' ').slice(0, 200);
    console.error(`[cortes-site] Drive recusou o vídeo ${id}: ${upstream.status} ${detail}`);
    return void res.writeHead(upstream.status === 416 ? 416 : 404, { ...SECURITY, 'X-Motivo': `drive-${upstream.status}` }).end();
  }
  const headers = { ...SECURITY, 'Content-Type': upstream.headers.get('content-type') ?? 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'public, max-age=3600' };
  for (const h of ['content-length', 'content-range']) {
    const v = upstream.headers.get(h);
    if (v) headers[h] = v;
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

/**
 * Renomear um vídeo (lápis no site): pede a senha de edição, só vale para vídeos das pastas listadas, e muda o nome
 * no próprio Google Drive. Senha errada demora 1 s para responder (não dá para adivinhar no chute).
 */
async function rename(req, res) {
  if (!editEnabled) return json(res, 403, { ok: false, error: 'Este site está só de leitura (falta configurar a edição).' });
  const body = await readJson(req).catch(() => null);
  if (!checkPassword(req.headers['x-senha'])) {
    await new Promise((r) => setTimeout(r, 1000));
    return json(res, 401, { ok: false, error: 'Senha de edição errada.' });
  }
  const id = typeof body?.id === 'string' && ID_RE.test(body.id) ? body.id : null;
  if (!id || !knownVideos.has(id)) return json(res, 404, { ok: false, error: 'Vídeo não encontrado nesta pasta.' });
  const name = cleanFileName(body.nome, videoFiles.get(id));
  if (!name) return json(res, 400, { ok: false, error: 'Digite um nome.' });
  try {
    const saved = await renameFile(id, name);
    videoFiles.set(id, saved);
    listingCache.clear();
    return json(res, 200, { ok: true, name: saved });
  } catch (e) {
    return json(res, 200, { ok: false, error: e instanceof Error ? e.message : String(e) });
  }
}

const HTML = pageHtml({ siteName: SITE_NAME });
const SCRIPT = pageScript({ siteName: SITE_NAME });

export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const path = url.pathname;
    if (req.method === 'POST' && path === '/api/renomear') return void (await rename(req, res));
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405, SECURITY).end();
    if (path === '/' || path === '/index.html' || /^\/p\/[^/]+\/?$/.test(path)) {
      res.writeHead(200, {
        ...SECURITY,
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; media-src 'self'; frame-src https://drive.google.com; img-src 'self' data: https://lh3.googleusercontent.com https://*.googleusercontent.com",
      });
      return void res.end(HTML);
    }
    if (path === '/app.js') {
      res.writeHead(200, { ...SECURITY, 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return void res.end(SCRIPT);
    }
    if (path === '/saude') return json(res, 200, { ok: true });
    if (path === '/api/projetos') return json(res, 200, { available: true, projects: await overview() });
    if (path === '/api/projeto') {
      const key = (url.searchParams.get('p') ?? '').slice(0, 200);
      const project = key ? await findProject(key) : null;
      if (!project) return json(res, 200, { available: true, missing: true, project: key, groups: [] });
      return json(res, 200, { available: true, edit: editEnabled, ...(await listing(project)) });
    }
    const m = /^\/d\/([\w-]{10,128})$/.exec(path);
    if (m && ID_RE.test(m[1])) return void (await streamVideo(req, res, m[1]));
    res.writeHead(404, SECURITY).end();
  } catch (e) {
    console.error('[cortes-site]', e);
    if (res.headersSent) return void res.destroy();
    // 200 com o motivo: o proxy do Easypanel troca respostas 5xx por uma página genérica dele (o motivo sumia).
    json(res, 200, { available: false, error: e instanceof Error ? e.message : String(e) });
  }
});

if (process.env.NODE_ENV !== 'test') server.listen(PORT, () => console.log(`[cortes-site] na porta ${PORT}`));
