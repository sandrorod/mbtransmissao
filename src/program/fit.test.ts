import { describe, expect, it } from 'vitest';
import { mosaicGrid } from './fit';

describe('mosaicGrid', () => {
  it('1 imagem ocupa a tela inteira', () => {
    expect(mosaicGrid(1, 1920, 1080, 0)).toEqual([{ x: 0, y: 0, w: 1920, h: 1080 }]);
  });

  it('4 imagens formam 2×2', () => {
    const cells = mosaicGrid(4, 1920, 1080, 0);
    expect(cells.map((c) => [c.x, c.y])).toEqual([[0, 0], [960, 0], [0, 540], [960, 540]]);
  });

  it('3 imagens: a última linha incompleta fica centralizada', () => {
    const cells = mosaicGrid(3, 1920, 1080, 0);
    expect(cells).toHaveLength(3);
    expect(cells[2].x).toBe(480);
    expect(cells[2].y).toBe(540);
  });

  it('nenhuma célula sai da tela, com espaço entre elas', () => {
    for (let n = 1; n <= 12; n++) {
      for (const c of mosaicGrid(n, 1920, 1080, 6)) {
        expect(c.x).toBeGreaterThanOrEqual(0);
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.x + c.w).toBeLessThanOrEqual(1920.001);
        expect(c.y + c.h).toBeLessThanOrEqual(1080.001);
      }
    }
  });
});
