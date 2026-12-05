// Página pública dos replays (replay.maisbasquete.com.br).
//
// Lê a pasta "Estúdio ao Vivo · Replays" do Google Drive — para onde o Estúdio envia cada replay sozinho — e mostra
// a transmissão mais recente (ou outra escolhida no topo), agrupada pelas pastas da área Replay. Fica no ar mesmo
// com o Mac desligado. Sem dependências: Node 20+ (fetch nativo).
//
// Variáveis de ambiente:
//   DRIVE_FOLDER_ID   id da pasta principal no Drive (compartilhada como "Qualquer pessoa com o link: leitor")
//   GOOGLE_API_KEY    chave de API do Google Cloud com a Google Drive API ativada (só lê arquivos públicos)
//   PORT              porta (padrão 80)
import http from 'node:http';
import { Readable } from 'node:stream';
import { pageHtml, pageScript } from './page.mjs';
import { masterHtml, masterScript } from './master.mjs';
import { checkPassword, cleanFileName, editEnabled, readJson, renameFile } from './drive-edit.mjs';

const ROOT = process.env.DRIVE_FOLDER_ID ?? '';
const KEY = process.env.GOOGLE_API_KEY ?? '';
const PORT = Number(process.env.PORT || 80);
const API = process.env.DRIVE_API_BASE || 'https://www.googleapis.com/drive/v3'; // DRIVE_API_BASE: só para testes
const FOLDER = 'application/vnd.google-apps.folder';
const ID_RE = /^[\w-]{10,128}$/;
const CACHE_MS = 10_000;

if (!ROOT || !KEY) console.warn('[replay-site] Falta DRIVE_FOLDER_ID e/ou GOOGLE_API_KEY: a página vai mostrar o erro.');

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
  return (await res.json()).files ?? [];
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
  const value = (await children(ROOT)).filter((f) => f.mimeType === FOLDER).map((f) => ({ id: f.id, name: f.name, createdAt: Date.parse(f.createdTime ?? '') || 0 }));
  projectsCache = { at: Date.now(), value };
  return value;
}

async function listing(projectId) {
  const cached = listingCache.get(projectId);
  if (cached && Date.now() - cached.at < CACHE_MS) return cached.value;
  const list = await projects();
  const project = list.find((p) => p.id === projectId);
  if (!project) return null;
  const top = await children(project.id);
  const groups = [];
  for (const folder of top.filter((f) => f.mimeType === FOLDER).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))) {
    groups.push({ name: folder.name, videos: (await children(folder.id)).filter(isVideo).map(video) });
  }
  groups.push({ name: null, videos: top.filter(isVideo).map(video) });
  for (const g of groups) for (const v of g.videos) { knownVideos.add(v.id); videoFiles.set(v.id, v.file); }
  const value = { project: project.name, projectId: project.id, groups };
  listingCache.set(projectId, { at: Date.now(), value });
  return value;
}

/** Resumo de cada transmissão para a página "Todas" (/todas): contagem por pasta, tamanho e capa. */
async function overview() {
  const list = await projects();
  const out = new Array(list.length);
  let next = 0;
  // 4 de cada vez: rápido sem estourar a cota do Drive quando há muitas transmissões.
  await Promise.all(Array.from({ length: Math.min(4, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      const p = list[i];
      try {
        const l = await listing(p.id);
        const all = l.groups.flatMap((g) => g.videos);
        const newest = all.reduce((a, b) => (!a || b.createdAt > a.createdAt ? b : a), null);
        out[i] = {
          id: p.id, name: p.name, createdAt: p.createdAt, latest: i === 0,
          groups: l.groups.filter((g) => g.videos.length).map((g) => ({ name: g.name ?? 'Fora de pasta', n: g.videos.length })),
          videos: all.length,
          bytes: all.reduce((s, v) => s + v.bytes, 0),
          lastAt: newest ? newest.createdAt : p.createdAt,
          cover: newest ? newest.src : null,
        };
      } catch (e) {
        out[i] = { id: p.id, name: p.name, createdAt: p.createdAt, latest: i === 0, groups: [], videos: 0, bytes: 0, lastAt: p.createdAt, cover: null, error: e instanceof Error ? e.message : String(e) };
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
      const list = await projects();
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
    if (req.method === 'POST' && path === '/renomear') return void (await rename(req, res));
    if (req.method !== 'GET' && req.method !== 'HEAD') return void res.writeHead(405, SECURITY).end();
    if (path === '/' || path === '/index.html') {
      res.writeHead(200, {
        ...SECURITY,
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; media-src 'self'; frame-src https://drive.google.com; img-src 'self' data: https://lh3.googleusercontent.com https://*.googleusercontent.com",
      });
      // Link de UMA transmissão (/?p=<id>): só ela, sem o botão Todas nem a escolha de outras transmissões
      const single = url.searchParams.has('p') || url.searchParams.has('projeto');
      return void res.end(single ? HTML_SINGLE : HTML);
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
    if (path === '/transmissoes') return json(res, 200, { available: true, projects: await overview() });
    if (path === '/app.js') {
      res.writeHead(200, { ...SECURITY, 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
      return void res.end(SCRIPT);
    }
    if (path === '/saude') return json(res, 200, { ok: true });
    if (path === '/projetos') {
      const list = await projects();
      return json(res, 200, { projects: list.map(({ id, name, createdAt }) => ({ id, name, createdAt })) });
    }
    if (path === '/drive') {
      let list = await projects();
      const wanted = url.searchParams.get('p') ?? url.searchParams.get('projeto');
      // Transmissão nova (pasta acabou de ser criada pelo Estúdio): busca a lista de novo em vez de esperar o cache
      if (wanted && ID_RE.test(wanted) && !list.some((p) => p.id === wanted) && Date.now() - projectsCache.at > 2000) {
        projectsCache = { at: 0, value: null };
        list = await projects();
      }
      const id = wanted && ID_RE.test(wanted) && list.some((p) => p.id === wanted) ? wanted : list[0]?.id;
      if (!id) return json(res, 200, { available: true, project: '', projectId: null, groups: [] });
      return json(res, 200, { available: true, edit: editEnabled, ...(await listing(id)) });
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
 * Renomear um replay (lápis no site): pede a senha de edição, só vale para vídeos das pastas listadas, e muda o nome
 * no próprio Google Drive. Senha errada demora 1 s para responder.
 */
async function rename(req, res) {
  if (!editEnabled) return json(res, 403, { ok: false, error: 'Este site está só de leitura (falta configurar a edição).' });
  const body = await readJson(req).catch(() => null);
  if (!checkPassword(req.headers['x-senha'])) {
    await new Promise((r) => setTimeout(r, 1000));
    return json(res, 401, { ok: false, error: 'Senha de edição errada.' });
  }
  const id = typeof body?.id === 'string' && ID_RE.test(body.id) ? body.id : null;
  if (!id || !knownVideos.has(id)) return json(res, 404, { ok: false, error: 'Replay não encontrado nesta pasta.' });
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

if (process.env.NODE_ENV !== 'test') server.listen(PORT, () => console.log(`[replay-site] na porta ${PORT}`));

// ─── Página (visual em page.mjs, o mesmo do link Wi‑Fi do Estúdio) ───────────────────────────────────────────
const HTML = pageHtml({ title: 'Replays', siteName: 'Mais Basquete', picker: true });
const HTML_SINGLE = pageHtml({ title: 'Replays', siteName: 'Mais Basquete', picker: false });
const SCRIPT = pageScript({ mode: 'site', title: 'Replays', siteName: 'Mais Basquete' });
const MASTER_HTML = masterHtml({ siteName: 'Mais Basquete' });
const MASTER_SCRIPT = masterScript();
