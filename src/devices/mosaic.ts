import { drawFit, mosaicGrid } from '../program/fit';
import { FrameReader } from '../program/frames';
import type { VideoSettings } from '../types/studio';
import { specKey, type StreamSpec } from './mediaPool';

/** O Mosaico aparece na lista como mais um dispositivo de vídeo. */
export const MOSAIC_ID = 'mosaico:principal';
export const MOSAIC_LABEL = 'Mosaico';
export const isMosaic = (deviceId: string) => deviceId.startsWith('mosaico:');

export interface MosaicMember {
  spec: StreamSpec;
  name: string;
  settings?: VideoSettings;
}

interface PoolLike {
  acquire(spec: StreamSpec): string;
  release(key: string): void;
  get(key: string): { stream: MediaStream | null; status: string } | undefined;
}

interface Held {
  key: string;
  member: MosaicMember;
  track: MediaStreamTrack | null;
  reader: FrameReader | null;
}

const WIDTH = 1920;
const HEIGHT = 1080;
const FPS = 30;
const GAP = 6;

/**
 * Dispositivo "Mosaico": junta numa grade todos os dispositivos marcados como mosaico.
 * Só abre as câmeras dos membros enquanto alguém usa o mosaico (Programa, miniatura ou outra tela);
 * as capturas são as mesmas do pool (o aparelho não abre duas vezes).
 */
export class Mosaic {
  private canvas = document.createElement('canvas');
  private ctx: CanvasRenderingContext2D;
  private members: MosaicMember[] = [];
  private held = new Map<string, Held>();
  private outputs: MediaStreamTrack[] = [];
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private pool: PoolLike) {
    this.canvas.width = WIDTH;
    this.canvas.height = HEIGHT;
    this.ctx = this.canvas.getContext('2d', { alpha: false })!;
  }

  setMembers(members: MosaicMember[]): void {
    this.members = members;
    if (this.timer) this.syncHeld();
  }

  /** Nova saída do mosaico (o pool chama ao abrir o dispositivo). */
  open(): MediaStream {
    const track = this.canvas.captureStream(FPS).getVideoTracks()[0];
    this.outputs.push(track);
    if (!this.timer) {
      this.syncHeld();
      this.draw();
      this.timer = setInterval(() => this.draw(), 1000 / FPS);
    }
    return new MediaStream([track]);
  }

  private syncHeld(): void {
    const wanted = new Map(this.members.map((m) => [specKey(m.spec), m]));
    for (const [key, held] of this.held) {
      if (wanted.has(key)) continue;
      held.reader?.stop();
      this.pool.release(held.key);
      this.held.delete(key);
    }
    for (const [key, member] of wanted) {
      const held = this.held.get(key);
      if (held) held.member = member;
      else this.held.set(key, { key: this.pool.acquire(member.spec), member, track: null, reader: null });
    }
  }

  private stopAll(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    for (const held of this.held.values()) {
      held.reader?.stop();
      this.pool.release(held.key);
    }
    this.held.clear();
  }

  private draw(): void {
    // O pool fecha a saída parando a trilha (sem evento): sem nenhuma viva, solta as câmeras.
    this.outputs = this.outputs.filter((t) => t.readyState === 'live');
    if (this.outputs.length === 0) {
      this.stopAll();
      return;
    }
    const ctx = this.ctx;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    const list = this.members.map((m) => this.held.get(specKey(m.spec))).filter((h): h is Held => Boolean(h));
    if (list.length === 0) {
      this.text('Nenhum dispositivo no mosaico', WIDTH / 2, HEIGHT / 2, 44, 'center');
      return;
    }
    const cells = mosaicGrid(list.length, WIDTH, HEIGHT, GAP);
    list.forEach((held, i) => {
      const cell = cells[i];
      const track = this.pool.get(held.key)?.stream?.getVideoTracks()[0] ?? null;
      if (track !== held.track) {
        held.reader?.stop();
        held.track = track;
        held.reader = track ? new FrameReader(track) : null;
      }
      ctx.fillStyle = '#111';
      ctx.fillRect(cell.x, cell.y, cell.w, cell.h);
      const video = held.reader?.latest;
      if (video) drawFit(ctx, video, video.videoWidth, video.videoHeight, cell, held.member.settings);
      else this.text('Sem sinal', cell.x + cell.w / 2, cell.y + cell.h / 2, Math.max(18, cell.h / 12), 'center');
      // Nome do dispositivo no canto de baixo.
      const size = Math.max(16, Math.min(34, cell.h / 14));
      ctx.font = `600 ${size}px -apple-system, "Helvetica Neue", sans-serif`;
      const w = ctx.measureText(held.member.name).width + size;
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(cell.x + size * 0.4, cell.y + cell.h - size * 2, w, size * 1.6);
      this.text(held.member.name, cell.x + size * 0.9, cell.y + cell.h - size * 1.2, size, 'left');
    });
  }

  private text(value: string, x: number, y: number, size: number, align: CanvasTextAlign): void {
    const ctx = this.ctx;
    ctx.font = `600 ${size}px -apple-system, "Helvetica Neue", sans-serif`;
    ctx.fillStyle = '#fff';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillText(value, x, y);
    ctx.textAlign = 'left';
  }
}
