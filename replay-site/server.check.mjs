// Testa o site dos replays com um Drive falso: página em branco sem link, só a pasta do link, /todas com senha,
// renomear e excluir pasta (o Google recusa a lixeira para quem não é dono: a pasta fica escondida).
// Arquivo .check.mjs (e não .test) para o vitest do Estúdio não tentar rodar: `npm test` aqui dentro.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dataDir = mkdtempSync(join(tmpdir(), 'replay-site-'));

const FOLDER = 'application/vnd.google-apps.folder';
const tree = {
  ROOTFOLDER01: [{ id: 'TRANS_0000001', name: 'Final', mimeType: FOLDER, createdTime: '2026-11-30T10:00:00Z' }],
  TRANS_0000001: [
    { id: 'PASTA_LANCES1', name: 'Jogo A', mimeType: FOLDER, createdTime: '2026-11-30T10:00:30Z' },
    { id: 'VID_SOLTO_001', name: 'Abertura.mp4', mimeType: 'video/mp4', size: '100', createdTime: '2026-11-30T10:01:00Z' },
  ],
  PASTA_LANCES1: [
    { id: 'SUB_QUARTO_01', name: '1º quarto', mimeType: FOLDER },
    { id: 'VID_LANCE_001', name: 'Cesta de 3.mp4', mimeType: 'video/mp4', size: '200', createdTime: '2026-11-30T10:02:00Z' },
  ],
  SUB_QUARTO_01: [{ id: 'VID_QUARTO_01', name: 'Toco.mp4', mimeType: 'video/mp4', size: '50', createdTime: '2026-11-30T10:03:00Z' }],
};
const rootEditable = process.env.TESTE_SEM_EDITOR !== '1';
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
    if (m && req.method === 'GET') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ capabilities: { canEdit: rootEditable } }));
    }
    if (m && req.method === 'PATCH') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const b = JSON.parse(body);
        // Conta de serviço não é dona: o Google recusa mandar para a lixeira
        if (b.trashed) { res.writeHead(403, { 'content-type': 'application/json' }); return res.end('{}'); }
        renamed.push({ id: m[1], name: b.name });
        // Drive atrasado: a listagem continua com o nome antigo; o site tem que mostrar a mudança mesmo assim
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ id: m[1], name: b.name }));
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
    NODE_ENV: 'test', DATA_DIR: dataDir, DRIVE_FOLDER_ID: 'ROOTFOLDER01', GOOGLE_API_KEY: 'k', DRIVE_API_BASE: f + '/drive',
    GOOGLE_SERVICE_ACCOUNT: Buffer.from(JSON.stringify(account)).toString('base64'), ADMIN_PASSWORD: 'segredo', DRIVE_EDIT_BASE: f + '/drive',
  });
  ({ server: site } = await import('./server.mjs'));
  await new Promise((r) => site.listen(0, r));
  base = `http://127.0.0.1:${site.address().port}`;
});
after(() => { site.close(); fake.close(); });

const rename = (id, nome, senha) => fetch(base + '/renomear', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Senha': senha }, body: JSON.stringify({ id, nome }) });

const get = (path, senha) => fetch(base + path, { headers: senha ? { 'X-Senha': senha } : {} });
const folderPost = (path, body, senha) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Senha': senha }, body: JSON.stringify(body) });

test('sem link: página em branco e nada listado', async () => {
  const html = await get('/').then((r) => r.text());
  assert.ok(!html.includes('<script'), 'a página sem link não carrega nada');
  const d = await get('/drive').then((r) => r.json());
  assert.equal(d.available, false);
  assert.equal(d.groups, undefined);
  assert.equal((await get('/projetos')).status, 404);
});

test('link da pasta: só ela, sem Todas e sem edição', async () => {
  const html = await get('/?p=PASTA_LANCES1').then((r) => r.text());
  assert.ok(!html.includes('/todas'), 'sem o botão Todas');
  assert.ok(!html.includes('id="projeto"'), 'sem escolher outra pasta');
  const d = await get('/drive?p=PASTA_LANCES1').then((r) => r.json());
  assert.equal(d.edit, false);
  assert.equal(d.project, 'Jogo A');
  assert.equal(d.groups.find((g) => g.name === null).videos[0].file, 'Cesta de 3.mp4');
  assert.equal(d.groups.find((g) => g.name === '1º quarto').videos[0].file, 'Toco.mp4');
  // link do projeto (o que o Estúdio dá): os vídeos soltos e os das subpastas
  const p = await get('/drive?p=TRANS_0000001').then((r) => r.json());
  assert.equal(p.project, 'Final');
  assert.equal(p.groups.find((g) => g.name === null).videos[0].file, 'Abertura.mp4');
  assert.equal(p.groups.find((g) => g.name === 'Jogo A').videos[0].file, 'Cesta de 3.mp4');
  // a pasta que guarda todos os projetos não tem link
  assert.equal((await get('/drive?p=ROOTFOLDER01').then((r) => r.json())).available, false);
  new Function(await get('/app.js').then((r) => r.text()));
});

test('/todas: só com senha, lista as subpastas e o projeto com vídeos soltos', async () => {
  new Function(await get('/todas.js').then((r) => r.text()));
  assert.equal((await get('/transmissoes')).status, 401);
  assert.equal((await get('/transmissoes', 'errada')).status, 401);
  const d = await get('/transmissoes', 'segredo').then((r) => r.json());
  assert.deepEqual(d.projects.map((p) => [p.name, p.videos]), [['Jogo A', 2], ['Final', 1]]);
  assert.equal(d.edit, rootEditable);
  if (rootEditable) assert.equal(d.editProblem, null);
  else assert.match(d.editProblem, /site@teste.* como Editor/);
});

test('contador: IPs diferentes por pasta, e o link do projeto conta nas subpastas', async () => {
  const open = (id, ip) => fetch(`${base}/drive?p=${id}`, { headers: { 'X-Forwarded-For': ip } });
  const counts = async () => Object.fromEntries((await get('/transmissoes', 'segredo').then((r) => r.json())).projects.map((p) => [p.name, p.visitors]));
  const was = await counts();
  for (const ip of ['200.1.1.1', '200.1.1.1', '9.9.9.9, 200.1.1.1', '200.1.1.2', '2804:14c:1:2:aaaa::1', '2804:14c:1:2:bbbb::9']) await open('PASTA_LANCES1', ip);
  assert.deepEqual(await counts(), { 'Jogo A': was['Jogo A'] + 3, Final: was.Final });
  await open('TRANS_0000001', '200.1.1.2');
  await open('TRANS_0000001', '200.1.1.3');
  assert.deepEqual(await counts(), { 'Jogo A': was['Jogo A'] + 4, Final: was.Final + 2 });
  await fetch(`${base}/?p=PASTA_LANCES1`, { headers: { 'X-Forwarded-For': '200.1.1.9' } }); // prévia de link: não conta
  assert.equal((await counts())['Jogo A'], was['Jogo A'] + 4);
  assert.ok(!readFileSync(join(dataDir, 'aberturas.txt'), 'utf8').includes('200.1.1'), 'o IP não é gravado');
  // servidor reiniciado: lê o arquivo e continua contando
  const again = await import('./visits.mjs?reinicio');
  assert.equal(again.visitors('PASTA_LANCES1', 'TRANS_0000001'), was['Jogo A'] + 4);
  again.countVisit('PASTA_LANCES1', '200.1.1.1');
  assert.equal(again.visitors('PASTA_LANCES1', 'TRANS_0000001'), was['Jogo A'] + 4);
});

test('quem vem pelo link não altera nada: só Baixar, e renomear replay não existe mais', async () => {
  const js = await get('/app.js').then((r) => r.text());
  assert.ok(!js.includes("'Renomear'") && !js.includes('/renomear'), 'sem Renomear na página do link');
  assert.equal((await rename('VID_LANCE_001', 'Bola de 3', 'segredo')).status, 405);
});

test('renomear e excluir pasta: só com senha; sem lixeira, a pasta some do site', async () => {
  assert.equal((await folderPost('/pasta/renomear', { id: 'PASTA_LANCES1', nome: 'X' }, 'errada')).status, 401);
  assert.equal((await folderPost('/pasta/excluir', { id: 'TRANS_0000001' }, 'segredo').then((x) => x.json())).ok, false, 'projeto com pastas dentro não é excluído');
  const r = await folderPost('/pasta/renomear', { id: 'PASTA_LANCES1', nome: 'Final Sub 13' }, 'segredo').then((x) => x.json());
  assert.equal(r.ok, true);
  assert.equal((await get('/drive?p=PASTA_LANCES1').then((x) => x.json())).project, 'Final Sub 13');
  const del = await folderPost('/pasta/excluir', { id: 'PASTA_LANCES1' }, 'segredo').then((x) => x.json());
  assert.deepEqual(del, { ok: true, trashed: false });
  assert.equal(renamed.at(-1).name, '[excluída] Final Sub 13');
  assert.equal((await get('/drive?p=PASTA_LANCES1').then((x) => x.json())).available, false, 'o link para de funcionar');
  assert.deepEqual((await get('/transmissoes', 'segredo').then((x) => x.json())).projects.map((p) => p.name), ['Final']);
});

test('chave da conta de serviço: aceita os jeitos comuns de colar e explica quando não dá', async () => {
  const { readAccount, describePaste } = await import('./drive-edit.mjs');
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const raw = JSON.stringify({ type: 'service_account', private_key: pem, client_email: 'a@b.iam.gserviceaccount.com' }, null, 2);
  const b64 = Buffer.from(raw).toString('base64');
  const ways = { json: raw, b64, aspas: `"${b64}"`, repetido: `GOOGLE_SERVICE_ACCOUNT=${b64}`, quebrado: b64.replace(/(.{76})/g, '$1\n'), aspasJson: `'${raw}'`, quebrasReais: raw.replace(/\\n/g, '\n'), escapado: raw.replace(/"/g, '\\"') };
  for (const [name, value] of Object.entries(ways)) {
    const acc = readAccount(value);
    assert.equal(acc?.client_email, 'a@b.iam.gserviceaccount.com', name);
    assert.equal(acc.private_key.trim(), pem.trim(), name);
  }
  for (const bad of ['', '{', 'a@b.iam.gserviceaccount.com', b64.slice(0, 1500)]) assert.equal(readAccount(bad), null);
  assert.match(describePaste('{'), /só o começo/);
  assert.match(describePaste('a@b.iam.gserviceaccount.com'), /só o e-mail/);
  assert.ok(!describePaste(b64.slice(0, 1500)).includes(b64.slice(0, 10)));
});
