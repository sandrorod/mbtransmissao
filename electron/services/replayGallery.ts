import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { clipName } from '../../src/utils/replayNames';
import { Readable } from 'node:stream';
import type { DriveListing, ReplayClip, ReplayFolder } from '../../src/types/studio';
import { validClipId } from './replay';
import { pageHtml, pageScript } from '../../replay-site/page.mjs';

/**
 * Avisos para as páginas abertas (SSE): replay novo, enviado ao Drive, renomeado, movido ou apagado.
 * A página recarrega a lista na hora (e ainda confere sozinha de tempos em tempos, se o aviso não chegar).
 */
export class GalleryEvents {
  private clients = new Set<ServerResponse>();
  private timer: ReturnType<typeof setTimeout> | null = null;

  subscribe(req: IncomingMessage, res: ServerResponse): void {
    if (this.clients.size >= 50) {
      res.writeHead(429).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive' });
    res.write('retry: 3000\n\n');
    this.clients.add(res);
    const ping = setInterval(() => res.write(': ping\n\n'), 15000);
    req.on('close', () => {
      clearInterval(ping);
      this.clients.delete(res);
    });
  }

  /** Algo mudou: avisa todas as páginas (vários avisos seguidos viram um só). */
  changed(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      for (const res of this.clients) res.write('data: mudou\n\n');
    }, 300);
  }

  get count(): number {
    return this.clients.size;
  }
}

/** O que a página precisa da pasta de replays (a ReplayStore do Estúdio). */
export interface GallerySource {
  list(): Promise<ReplayClip[]>;
  folders(): Promise<ReplayFolder[]>;
  path(id: string): string;
  /** Nome do projeto (título da página). */
  project?: () => Promise<string>;
  /** Avisos de mudança para as páginas abertas. */
  events?: GalleryEvents;
  /** Pasta do projeto no Google Drive (null = Drive não conectado). */
  drive?: {
    list(): Promise<DriveListing | null>;
    stream(fileId: string, range: string | undefined): Promise<Response>;
  };
}

export interface GalleryItem {
  id: string;
  name: string;
  folder: string | null;
  createdAt: number;
  seconds: number;
  bytes: number;
  note: string;
  /** Trecho que vai ao ar (corte feito no Estúdio), em segundos. */
  start: number;
  end: number | null;
}

/** Lista para a página: pastas (na ordem do Estúdio) e replays, do mais novo para o mais antigo. */
export async function galleryList(source: GallerySource): Promise<{ project: string; folders: { id: string; name: string }[]; clips: GalleryItem[] }> {
  const [clips, folders, project] = await Promise.all([source.list(), source.folders(), source.project?.() ?? Promise.resolve('')]);
  return {
    project,
    folders: folders.map((f) => ({ id: f.id, name: f.name })),
    clips: clips.map((c) => ({ id: c.id, name: clipName(clips, c.id), folder: c.folder ?? null, createdAt: c.createdAt, seconds: c.seconds, bytes: c.bytes, note: c.note ?? '', start: c.start ?? 0, end: c.end ?? null })),
  };
}

/** Nome do arquivo baixado (só caracteres seguros para o cabeçalho). */
const downloadName = (name: string, id: string) => {
  const ascii = name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w .-]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100) || 'replay';
  return { ascii: `${ascii}.mp4`, utf8: encodeURIComponent(`${name.slice(0, 100)}.mp4`), fallback: id };
};

/**
 * Rotas da página dos replays (depois de /r/<link secreto>/):
 *   (vazio)          página
 *   app.js           script da página
 *   lista            JSON com pastas e replays
 *   v/<arquivo>      vídeo (com Range: dá para avançar e voltar); ?baixar=1 baixa o arquivo
 */
export async function handleGallery(source: GallerySource, rest: string[], url: URL, req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  if (rest.length === 0) {
    // Sem a barra no fim, "app.js" e "lista" seriam procurados fora do link secreto (página ficava em "Carregando…").
    if (!url.pathname.endsWith('/')) {
      res.writeHead(302, { Location: `${url.pathname}/`, 'Cache-Control': 'no-store' }).end();
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; connect-src 'self'; media-src 'self'; img-src 'self' data:",
    });
    res.end(GALLERY_HTML);
    return;
  }
  if (rest[0] === 'app.js' && rest.length === 1) {
    res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(GALLERY_SCRIPT);
    return;
  }
  if (rest[0] === 'lista' && rest.length === 1) {
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(await galleryList(source)));
    return;
  }
  if (rest[0] === 'eventos' && rest.length === 1 && source.events) {
    source.events.subscribe(req, res);
    return;
  }
  if (rest[0] === 'drive' && rest.length === 1) {
    let body: unknown;
    try {
      const listing = source.drive ? await source.drive.list() : null;
      body = listing ? { available: true, ...listing } : { available: false, error: null };
    } catch (e) {
      body = { available: false, error: e instanceof Error ? e.message : String(e) };
    }
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(body));
    return;
  }
  if (rest[0] === 'd' && rest.length === 2 && /^[\w-]{10,128}$/.test(rest[1]) && source.drive) {
    // Vídeo do Drive passando pelo Estúdio (funciona mesmo com a pasta só para a conta conectada).
    const upstream = await source.drive.stream(rest[1], typeof req.headers.range === 'string' ? req.headers.range : undefined);
    if (!upstream.ok || !upstream.body) {
      res.writeHead(upstream.status === 416 ? 416 : 404).end();
      return;
    }
    const headers: Record<string, string> = { 'Content-Type': upstream.headers.get('content-type') ?? 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' };
    for (const h of ['content-length', 'content-range']) {
      const v = upstream.headers.get(h);
      if (v) headers[h] = v;
    }
    const wanted = url.searchParams.get('nome');
    if (url.searchParams.get('baixar') === '1') {
      const n = downloadName(wanted?.slice(0, 120) || 'replay', rest[1]);
      headers['Content-Disposition'] = `attachment; filename="${n.ascii}"; filename*=UTF-8''${n.utf8}`;
    }
    res.writeHead(upstream.status, headers);
    if (req.method === 'HEAD') {
      res.end();
      void upstream.body.cancel().catch(() => undefined);
      return;
    }
    const stream = Readable.fromWeb(upstream.body as import('node:stream/web').ReadableStream);
    stream.on('error', () => res.destroy());
    req.on('close', () => stream.destroy());
    stream.pipe(res);
    return;
  }
  if (rest[0] === 'v' && rest.length === 2 && validClipId(rest[1])) {
    const id = rest[1];
    const file = source.path(id);
    const info = await stat(file).catch(() => null);
    if (!info) {
      res.writeHead(404).end();
      return;
    }
    const headers: Record<string, string> = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' };
    if (url.searchParams.get('baixar') === '1') {
      const clips = await source.list();
      const n = downloadName(clipName(clips, id), id);
      headers['Content-Disposition'] = `attachment; filename="${n.ascii}"; filename*=UTF-8''${n.utf8}`;
    }
    const size = info.size;
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
    let start = 0;
    let end = size - 1;
    if (range && (range[1] || range[2])) {
      if (range[1]) {
        start = Number(range[1]);
        end = range[2] ? Math.min(Number(range[2]), size - 1) : size - 1;
      } else {
        start = Math.max(0, size - Number(range[2]));
      }
      if (start > end || start >= size) {
        res.writeHead(416, { 'Content-Range': `bytes */${size}` }).end();
        return;
      }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': String(end - start + 1) });
    } else {
      res.writeHead(200, { ...headers, 'Content-Length': String(size) });
    }
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    const stream = createReadStream(file, { start, end });
    stream.on('error', () => res.destroy());
    req.on('close', () => stream.destroy());
    stream.pipe(res);
    return;
  }
  res.writeHead(404).end();
}

// Visual da página: o mesmo do site público (replay-site/page.mjs).
const GALLERY_HTML = pageHtml({ title: 'Replays', siteName: 'Estúdio ao Vivo', picker: false });

/** Script da página (arquivo próprio: a política de segurança não aceita script dentro do HTML). */
const GALLERY_SCRIPT = pageScript({ mode: 'estudio', title: 'Replays', siteName: 'Estúdio ao Vivo' });
