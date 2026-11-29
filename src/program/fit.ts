import type { VideoSettings } from '../types/studio';
import type { Rect } from './compositor';

/**
 * Desenha a imagem inteira dentro da caixa, sem cortar nem distorcer (sobra preto em volta),
 * já girada e espelhada como nas configurações do dispositivo. sw/sh = tamanho real da imagem.
 */
export function drawFit(ctx: CanvasRenderingContext2D, image: CanvasImageSource, sw: number, sh: number, box: Rect, settings?: Pick<VideoSettings, 'rotation' | 'mirror'>): void {
  if (sw <= 0 || sh <= 0 || box.w <= 0 || box.h <= 0) return;
  const rotation = settings?.rotation ?? 0;
  const sideways = rotation === 90 || rotation === 270;
  const shownW = sideways ? sh : sw;
  const shownH = sideways ? sw : sh;
  const scale = Math.min(box.w / shownW, box.h / shownH);
  ctx.save();
  ctx.translate(box.x + box.w / 2, box.y + box.h / 2);
  if (rotation) ctx.rotate((rotation * Math.PI) / 180);
  if (settings?.mirror) ctx.scale(-1, 1);
  ctx.drawImage(image, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale);
  ctx.restore();
}

/** Grade do mosaico: colunas e linhas para n imagens numa tela 16:9 (1 = inteira, 2 = lado a lado, 4 = 2×2…). */
export function mosaicGrid(n: number, width: number, height: number, gap: number): Rect[] {
  if (n <= 0) return [];
  // Escolhe a grade que deixa cada célula 16:9 o maior possível.
  let best = { cols: 1, rows: n, size: 0 };
  for (let cols = 1; cols <= n; cols++) {
    const rows = Math.ceil(n / cols);
    const cw = (width - gap * (cols - 1)) / cols;
    const ch = (height - gap * (rows - 1)) / rows;
    const size = Math.min(cw, (ch * 16) / 9);
    if (size > best.size) best = { cols, rows, size };
  }
  const { cols, rows } = best;
  const cw = (width - gap * (cols - 1)) / cols;
  const ch = (height - gap * (rows - 1)) / rows;
  const cells: Rect[] = [];
  for (let i = 0; i < n; i++) {
    const row = Math.floor(i / cols);
    // Última linha incompleta fica centralizada.
    const inRow = row === rows - 1 ? n - row * cols : cols;
    const offset = ((cols - inRow) * (cw + gap)) / 2;
    cells.push({ x: offset + (i % cols) * (cw + gap), y: row * (ch + gap), w: cw, h: ch });
  }
  return cells;
}
