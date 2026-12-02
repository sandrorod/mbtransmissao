// Testa o site com um Drive falso: master, página do projeto (por id e por nome) e passagem do vídeo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generateKeyPairSync } from 'node:crypto';

const FOLDER = 'application/vnd.google-apps.folder';
const tree = {
  ROOTFOLDER01: [
    { id: 'PROJ_FINAL_01', name: 'Final Sub-17', mimeType: FOLDER, createdTime: '2026-11-30T10:00:00Z' },
    { id: 'PROJ_VAZIO_01', name: 'Treino', mimeType: FOLDER, createdTime: '2026-11-29T10:00:00Z' },
  ],
  PROJ_FINAL_01: [
    { id: 'CAT_CESTAS_01', name: 'CESTAS', mimeType: FOLDER },
    { id: 'CAT_JOGO_0001', name: 'JOGO_COMPLETO', mimeType: FOLDER },
  ],
  CAT_CESTAS_01: [{ id: 'VIDEO_CESTA_1', name: 'CESTA_20261130_191000.mp4', mimeType: 'video/mp4', size: '2048', createdTime: '2026-11-30T19:10:00Z' }],
  CAT_JOGO_0001: [{ id: 'VIDEO_JOGO_01', name: 'JOGO_COMPLETO_20261130_180000.mp4', mimeType: 'video/mp4', size: '9000', createdTime: '2026-11-30T20:00:00Z', videoMediaMetadata: { durationMillis: '3600000' } }],
  PROJ_VAZIO_01: [],
};
let fake, site, base;
const renamed = [];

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
        const { name } = JSON.parse(body);
        renamed.push({ id: m[1], name, auth: req.headers.authorization });
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: m[1], name }));
      });
      return;
    }
    if (u.pathname === '/download') {
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': '5' });
      return res.end('VIDEO');
    }
    res.writeHead(404).end();
  });
  await new Promise((r) => fake.listen(0, r));
  const f = `http://127.0.0.1:${fake.address().port}`;
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const account = { client_email: 'site@teste.iam.gserviceaccount.com', private_key: privateKey.export({ type: 'pkcs8', format: 'pem' }), token_uri: f + '/token' };
  Object.assign(process.env, { GOOGLE_SERVICE_ACCOUNT: JSON.stringify(account), EDIT_PASSWORD: 'segredo', DRIVE_EDIT_BASE: f + '/drive' });
  Object.assign(process.env, { NODE_ENV: 'test', DRIVE_FOLDER_ID: 'ROOTFOLDER01', GOOGLE_API_KEY: 'k', DRIVE_API_BASE: f + '/drive', DRIVE_DOWNLOAD_BASE: f + '/download' });
  ({ server: site } = await import('./server.mjs'));
  await new Promise((r) => site.listen(0, r));
  base = `http://127.0.0.1:${site.address().port}`;
});
after(() => { site.close(); fake.close(); });

const get = (p) => fetch(base + p).then((r) => r.json());

test('master lista os projetos com contagens, mais recente primeiro', async () => {
  const d = await get('/api/projetos');
  assert.equal(d.available, true);
  assert.deepEqual(d.projects.map((p) => p.name), ['Final Sub-17', 'Treino']);
  const final = d.projects[0];
  assert.equal(final.videos, 2);
  assert.deepEqual(final.counts, { JOGO_COMPLETO: 1, CESTAS: 1 });
  // Capa = o vídeo gravado por último (a cesta das 19:10, depois do jogo das 18:00).
  assert.equal(final.cover.id, 'VIDEO_CESTA_1');
  assert.equal(d.projects[1].videos, 0);
});

test('página do projeto por id e pelo nome da pasta, jogo completo primeiro', async () => {
  for (const key of ['PROJ_FINAL_01', 'Final Sub-17', 'final sub-17']) {
    const d = await get('/api/projeto?p=' + encodeURIComponent(key));
    assert.equal(d.project, 'Final Sub-17');
    assert.deepEqual(d.groups.map((g) => g.name), ['Jogo completo', 'Cestas']);
    assert.equal(d.groups[1].videos[0].name, 'Cesta');
    assert.equal(d.groups[1].videos[0].createdAt, Date.parse('2026-11-30T19:10:00-03:00'));
  }
  assert.equal((await get('/api/projeto?p=Nao%20existe')).missing, true);
});

test('páginas HTML e vídeo passam; vídeo de fora da pasta não', async () => {
  for (const p of ['/', '/p/Final%20Sub-17']) {
    const r = await fetch(base + p);
    assert.equal(r.status, 200);
    assert.match(await r.text(), /app\.js/);
  }
  const js = await fetch(base + '/app.js').then((r) => r.text());
  new Function(js); // sintaxe do script da página
  const v = await fetch(base + '/d/VIDEO_CESTA_1');
  assert.equal(v.status, 200);
  assert.equal(await v.text(), 'VIDEO');
  assert.equal((await fetch(base + '/d/OUTRO_ARQUIVO_X')).status, 404);
});

const rename = (id, nome, senha) => fetch(base + '/api/renomear', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Senha': senha }, body: JSON.stringify({ id, nome }) });

test('renomear: senha certa muda o nome no Drive e mantém o .mp4; senha errada e vídeo de fora são recusados', async () => {
  await get('/api/projeto?p=PROJ_FINAL_01');
  assert.equal((await rename('VIDEO_CESTA_1', 'Cesta do Pedro', 'errada')).status, 401);
  assert.equal(renamed.length, 0);
  assert.equal((await rename('OUTRO_ARQUIVO_X', 'x', 'segredo')).status, 404);
  const ok = await (await rename('VIDEO_CESTA_1', 'Cesta do Pedro / 3 pontos', 'segredo')).json();
  assert.equal(ok.ok, true);
  assert.deepEqual(renamed.at(-1), { id: 'VIDEO_CESTA_1', name: 'Cesta do Pedro 3 pontos.mp4', auth: 'Bearer tok' });
  assert.equal((await get('/api/projeto?p=PROJ_FINAL_01')).edit, true);
});
