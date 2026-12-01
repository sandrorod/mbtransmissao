// Testa o site com um Drive falso: master, página do projeto (por id e por nome) e passagem do vídeo.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';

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

before(async () => {
  fake = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/drive/files') {
      const parent = /'([^']+)' in parents/.exec(u.searchParams.get('q'))[1];
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ files: tree[parent] ?? [] }));
    }
    if (u.pathname === '/download') {
      res.writeHead(200, { 'content-type': 'video/mp4', 'content-length': '5' });
      return res.end('VIDEO');
    }
    res.writeHead(404).end();
  });
  await new Promise((r) => fake.listen(0, r));
  const f = `http://127.0.0.1:${fake.address().port}`;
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
  assert.equal(final.cover.id, 'VIDEO_JOGO_01');
  assert.equal(d.projects[1].videos, 0);
});

test('página do projeto por id e pelo nome da pasta, jogo completo primeiro', async () => {
  for (const key of ['PROJ_FINAL_01', 'Final Sub-17', 'final sub-17']) {
    const d = await get('/api/projeto?p=' + encodeURIComponent(key));
    assert.equal(d.project, 'Final Sub-17');
    assert.deepEqual(d.groups.map((g) => g.name), ['Jogo completo', 'Cestas']);
    assert.equal(d.groups[1].videos[0].name, 'Cesta · 30/11/2026 19:10:00');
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
