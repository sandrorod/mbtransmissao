import { chmodSync, existsSync, mkdtempSync, symlinkSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { RemoteTunnel } from './remoteTunnel';

const real = join(homedir(), 'Library/Application Support/Estúdio ao Vivo/cloudflared/cloudflared');

describe.skipIf(!existsSync(real))('túnel fixo', () => {
  it('token recusado vira erro em segundos (sem ficar "ligando")', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cf-'));
    symlinkSync(real, join(dir, 'cloudflared'));
    const tunnel = new RemoteTunnel(dir, () => undefined, () => undefined);
    const fake = Buffer.from(JSON.stringify({ a: '0'.repeat(32), t: '11111111-1111-1111-1111-111111111111', s: Buffer.alloc(32).toString('base64') })).toString('base64');
    const t0 = Date.now();
    await tunnel.start(8443, { token: fake, url: 'https://cam.exemplo.com.br' });
    while (tunnel.state.state !== 'erro' && Date.now() - t0 < 30000) await new Promise((r) => setTimeout(r, 200));
    tunnel.stop();
    expect(tunnel.state.state === 'desligado' || tunnel.state.state === 'erro').toBe(true);
    expect(Date.now() - t0).toBeLessThan(30000);
  }, 40000);
});

describe('túnel fixo em computador novo', () => {
  /** Imita o cloudflared: sem o arquivo do --origin-ca-pool ele fecha; com ele, conecta. */
  const FAKE = `#!/bin/sh
prev=""
for a in "$@"; do
  if [ "$prev" = "--origin-ca-pool" ] && [ ! -s "$a" ]; then echo "failed to start origin: Error loading cert pool" >&2; exit 1; fi
  prev="$a"
done
echo "INF Registered tunnel connection" >&2
exec sleep 20
`;
  it('pasta do cloudflared ainda não existe: grava o certificado depois de criá-la e o link sai', async () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'cf-novo-')), 'cloudflared');
    const tunnel = new RemoteTunnel(dir, () => undefined, () => undefined);
    // No lugar do download: cria a pasta só nesse momento, como no computador novo.
    (tunnel as unknown as { ensureBinary: () => Promise<void> }).ensureBinary = async () => {
      const { mkdirSync } = await import('node:fs');
      mkdirSync(dir);
      writeFileSync(join(dir, 'cloudflared'), FAKE);
      chmodSync(join(dir, 'cloudflared'), 0o755);
    };
    await tunnel.start(8443, { token: 'x', url: 'https://cam.exemplo.com.br', certificate: 'CERT' });
    const t0 = Date.now();
    while (tunnel.state.state === 'preparando' && Date.now() - t0 < 5000) await new Promise((r) => setTimeout(r, 50));
    const state = tunnel.state;
    tunnel.stop();
    expect(state).toEqual({ state: 'ligado', url: 'https://cam.exemplo.com.br', message: null });
    expect(existsSync(join(dir, 'estudio-origem.pem'))).toBe(true);
    // O teste espera até 5 s pelo túnel: o teto precisa ser maior que isso, senão o vitest corta antes.
  }, 20000);
});
