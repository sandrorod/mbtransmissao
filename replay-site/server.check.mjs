// Testa o site dos replays com um Drive falso: lista a transmissão e renomeia um replay (senha + conta de serviço).
// Arquivo .check.mjs (e não .test) para o vitest do Estúdio não tentar rodar: `npm test` aqui dentro.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generateKeyPairSync } from 'node:crypto';

const FOLDER = 'application/vnd.google-apps.folder';
const tree = {
  ROOTFOLDER01: [{ id: 'TRANS_0000001', name: 'Final', mimeType: FOLDER, createdTime: '2026-11-30T10:00:00Z' }],
  TRANS_0000001: [
    { id: 'PASTA_LANCES1', name: 'Lances', mimeType: FOLDER },
    { id: 'VID_SOLTO_001', name: 'Abertura.mp4', mimeType: 'video/mp4', size: '100', createdTime: '2026-11-30T10:01:00Z' },
  ],
  PASTA_LANCES1: [{ id: 'VID_LANCE_001', name: 'Cesta de 3.mp4', mimeType: 'video/mp4', size: '200', createdTime: '2026-11-30T10:02:00Z' }],
};
const renamed = [];
let fake, site, base;

before(async () => {
  fake = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/drive/files') {
      const parent = /'([^']+)' in parents/.exec(u.searchParams.get('q'))[1];
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ files: tree[parent] ?? [] }));
    }
    if (u.pathname === '/token' && req.method === 'POST') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ access_token: 'tok', expires_in: 3600 }));
    }
    const m = /^\/drive\/files\/([\w-]+)$/.exec(u.pathname);
    if (m && req.method === 'PATCH') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        renamed.push({ id: m[1], name: JSON.parse(body).name });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: m[1], name: JSON.parse(body).name }));
      });
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise((r) => fake.listen(0, r));
  const f = `http://127.0.0.1:${fake.address().port}`;
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { client_email: 'site@teste.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: f + '/token' };
  Object.assign(process.env, {
    NODE_ENV: 'test', DRIVE_FOLDER_ID: 'ROOTFOLDER01', GOOGLE_API_KEY: 'k', DRIVE_API_BASE: f + '/drive',
    GOOGLE_SERVICE_ACCOUNT: Buffer.from(JSON.stringify(account)).toString('base64'), EDIT_PASSWORD: 'segredo', DRIVE_EDIT_BASE: f + '/drive',
  });
  ({ server: site } = await import('./server.mjs'));
  await new Promise((r) => site.listen(0, r));
  base = `http://127.0.0.1:${site.address().port}`;
});
after(() => { site.close(); fake.close(); });

const rename = (id, nome, senha) => fetch(base + '/renomear', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Senha': senha }, body: JSON.stringify({ id, nome }) });

test('lista a transmissão e diz que dá para editar', async () => {
  const d = await fetch(base + '/drive').then((r) => r.json());
  assert.equal(d.edit, true);
  assert.equal(d.groups.find((g) => g.name === 'Lances').videos[0].file, 'Cesta de 3.mp4');
  new Function(await fetch(base + '/app.js').then((r) => r.text()));
});

test('renomeia no Drive com a senha certa e mantém o .mp4', async () => {
  assert.equal((await rename('VID_LANCE_001', 'Bola de 3', 'errada')).status, 401);
  assert.equal((await rename('NAO_LISTADO_1', 'x', 'segredo')).status, 404);
  const ok = await (await rename('VID_LANCE_001', 'Bola de 3 do Pedro', 'segredo')).json();
  assert.equal(ok.ok, true);
  assert.deepEqual(renamed, [{ id: 'VID_LANCE_001', name: 'Bola de 3 do Pedro.mp4' }]);
});
