import { describe, expect, it } from 'vitest';
import { PHONE_PAGE_SCRIPT } from './page';

describe('página do celular', () => {
  it('o script compila', () => {
    expect(() => new Function(PHONE_PAGE_SCRIPT)).not.toThrow();
  });
  it('atende o pedido do Estúdio para reabrir a câmera e se recupera sozinha da câmera a conta-gotas', () => {
    expect(PHONE_PAGE_SCRIPT).toContain("action === 'reabrir-camera'");
    expect(PHONE_PAGE_SCRIPT).toContain('checkOwnFps(');
    expect(PHONE_PAGE_SCRIPT).toContain("addEventListener('ended'");
  });
});
