import { mkdtempSync } from 'node:fs';
import { request } from 'node:https';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { PhoneServer } from './phoneServer';
import type { PhoneEvent } from '../../src/types/studio';

/** GET no servidor (certificado próprio: aceita sem verificar). */
function get(port: number, path: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method: 'GET', rejectUnauthorized: false }, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', (c: string) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
    });
    req.on('error', reject);
    req.end();
  });
}

let server: PhoneServer | null = null;
afterEach(() => server?.stop());

describe('servidor dos celulares (link público, consulta longa)', () => {
  it('celular que cai e abre o link de novo antes de sair da lista entra de novo e recebe "pronto"', async () => {
    const events: PhoneEvent[] = [];
    server = new PhoneServer(join(mkdtempSync(join(tmpdir(), 'ps-')), 'celulares.json'), (e) => events.push(e));
    await server.start(18443);
    server.setStudioReady();
    const base = `/c/${server.token}/espera?id=celular-1&nome=Quadra`;

    const first = await get(server.port, `${base}&c=abertura1`);
    expect(JSON.parse(first.body)).toEqual([{ t: 'pronto' }]);
    expect(events.filter((e) => e.t === 'entrou')).toHaveLength(1);

    // Mesma abertura consultando de novo (rede oscilou): não recomeça. Responde vazio (espera até 20 s; aqui não espera).
    events.length = 0;

    // Celular fechou e abriu o link de novo (código novo): entra de novo e recebe "pronto" na hora.
    const again = await get(server.port, `${base}&c=abertura2`);
    expect(JSON.parse(again.body)).toEqual([{ t: 'pronto' }]);
    expect(events.filter((e) => e.t === 'entrou')).toHaveLength(1);
    expect(server.list()).toHaveLength(1);
  });

  it('renovar o link: o antigo responde 404 (o celular mostra "link renovado")', async () => {
    server = new PhoneServer(join(mkdtempSync(join(tmpdir(), 'ps-')), 'celulares.json'), () => undefined);
    await server.start(18463);
    const old = server.token;
    await server.newToken();
    expect(server.token).not.toBe(old);
    expect((await get(server.port, `/c/${old}/espera?id=celular-1&nome=X&c=a`)).status).toBe(404);
  });
});
