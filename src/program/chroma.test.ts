import { describe, expect, it } from 'vitest';
import { hexToRgb, unmixKey } from './chroma';

const GREEN = hexToRgb('#00ff00');

describe('borda do conta-gotas (unmixKey)', () => {
  it('pixel do objeto (alfa 1) não é alterado', () => {
    expect(unmixKey([0.8, 0.2, 0.1], GREEN, 1)).toEqual([0.8, 0.2, 0.1]);
  });

  it('pixel do fundo (alfa 0) não deixa a cor removida aparecer', () => {
    expect(unmixKey(GREEN, GREEN, 0)).toEqual([0, 0, 0]);
  });

  it('borda meio a meio: o verde da mistura sai e sobra só a cor do objeto', () => {
    // Objeto vermelho puro sobre fundo verde: o contorno suavizado da imagem gravou metade de cada.
    const borda: [number, number, number] = [0.5, 0.5, 0];
    const [r, g, b] = unmixKey(borda, GREEN, 0.5);
    expect(g).toBeCloseTo(0, 5); // era 0,5 de verde: a auréola sumiu
    expect(r).toBeCloseTo(0.5, 5); // metade do vermelho, que é o próprio alfa (pré-multiplicado)
    expect(b).toBeCloseTo(0, 5);
  });

  it('nenhum alfa de borda deixa resto da cor removida num objeto que não tem essa cor', () => {
    // Objeto azul (sem verde nenhum) misturado ao fundo verde em várias proporções.
    for (let a = 0; a <= 1.0001; a += 0.05) {
      const pixel: [number, number, number] = [0, 1 - a, a]; // azul*a + verde*(1-a)
      const [, g] = unmixKey(pixel, GREEN, a);
      expect(g).toBeCloseTo(0, 5);
    }
  });

  it('funciona com qualquer cor de fundo, não só verde (ex.: fundo branco)', () => {
    const white = hexToRgb('#ffffff');
    const pixel: [number, number, number] = [0.75, 0.5, 0.5]; // vermelho 0,5 sobre branco, alfa 0,5
    const out = unmixKey(pixel, white, 0.5);
    expect(out[0]).toBeCloseTo(0.25, 5);
    expect(out[1]).toBeCloseTo(0, 5);
    expect(out[2]).toBeCloseTo(0, 5);
  });

  it('não devolve valor negativo nem acima de 1', () => {
    for (const a of [0, 0.3, 0.7, 1]) {
      for (const out of [unmixKey([0, 0, 0], GREEN, a), unmixKey([1, 1, 1], GREEN, a)]) {
        for (const v of out) {
          expect(v).toBeGreaterThanOrEqual(0);
          expect(v).toBeLessThanOrEqual(1);
        }
      }
    }
  });
});
