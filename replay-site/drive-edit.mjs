// Edição no Google Drive pelo site (renomear vídeos). O site em si só lê arquivos públicos com a chave de API; para
// mudar alguma coisa ele usa uma CONTA DE SERVIÇO do Google, com quem a pasta foi compartilhada como Editor.
// (Token de login comum de app "em teste" expira em 7 dias; a conta de serviço não expira.)
//
// Variáveis de ambiente:
//   GOOGLE_SERVICE_ACCOUNT  o JSON da chave da conta de serviço (inteiro, ou em base64)
//   ADMIN_PASSWORD          senha da página /todas (sem ela vale a EDIT_PASSWORD)
// Sem a conta e uma das senhas, o site fica só de leitura.
import { createPrivateKey, createSign, timingSafeEqual } from 'node:crypto';

const DRIVE = process.env.DRIVE_EDIT_BASE || 'https://www.googleapis.com/drive/v3'; // DRIVE_EDIT_BASE: só para testes
const SCOPE = 'https://www.googleapis.com/auth/drive';

/** Lê a chave aceitando os tropeços comuns ao colar: aspas em volta, nome da variável repetido, quebras de linha. */
export function readAccount(raw) {
  let text = cleanPaste(raw);
  if (!text) return null;
  if (!text.includes('{')) text = Buffer.from(text.replace(/\s+/g, ''), 'base64').toString('utf8');
  let acc = null;
  try {
    acc = JSON.parse(text);
  } catch {
    // JSON estragado pelo painel (\n da chave virou quebra de linha, aspas com barra): pega só os campos necessários
    const field = (name) => new RegExp(`\\\\?"${name}\\\\?"\\s*:\\s*\\\\?"([^"]+?)\\\\?"`).exec(text)?.[1];
    acc = { client_email: field('client_email'), private_key: field('private_key') };
  }
  if (!acc?.client_email || !acc.private_key) return null;
  const key = String(acc.private_key).replace(/\\+n/g, '\n');
  try {
    createPrivateKey(key); // chave cortada no meio: melhor avisar agora do que falhar ao renomear
  } catch {
    return null;
  }
  return { ...acc, private_key: key };
}
const cleanPaste = (raw) => String(raw ?? '').trim().replace(/^['"]+/, '').replace(/^(\s*GOOGLE_SERVICE_ACCOUNT\s*=\s*)+/, '').replace(/^['"]+|['"]+$/g, '').trim();

/** O que chegou na variável, sem mostrar o conteúdo (para o aviso de /todas). */
export function describePaste(raw) {
  const text = cleanPaste(raw);
  const size = `chegaram ${text.length} caracteres`;
  if (text.includes('@') && !text.includes('{')) return `${size}, parece ser só o e-mail. Tem que ser o conteúdo do arquivo .json`;
  if (text.startsWith('{') && text.length < 1000) return `${size}, só o começo do arquivo: o Easypanel cortou nas quebras de linha. Cole em uma linha só (base64)`;
  if (text.length < 1000) return `${size}, e o certo são uns 3000. Copie de novo com o comando e cole em uma linha só`;
  return `${size}, mas não dá para ler a chave (cortada ou misturada com outro texto). Apague a linha e cole de novo`;
}

const account = readAccount(process.env.GOOGLE_SERVICE_ACCOUNT ?? '');
const password = process.env.EDIT_PASSWORD ?? '';
/** Senha da página /todas (a única que mostra todas as pastas e deixa copiar link, renomear e excluir). */
const adminPassword = process.env.ADMIN_PASSWORD || password;

if (process.env.GOOGLE_SERVICE_ACCOUNT && !account) console.warn('[edição] GOOGLE_SERVICE_ACCOUNT inválida: o site fica só de leitura.');

/** O site pode renomear e excluir? (conta de serviço e a senha de /todas configuradas) */
export const editEnabled = Boolean(account && adminPassword);
/** E-mail com quem compartilhar a pasta do Drive como Editor. */
export const editAccountEmail = account?.client_email ?? null;

/** A página /todas pode ser aberta? (tem senha configurada) */
export const adminEnabled = Boolean(adminPassword);

const same = (given, expected) => {
  if (typeof given !== 'string' || !expected) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
};
export const checkAdmin = (given) => same(given, adminPassword);

const b64url = (data) => Buffer.from(data).toString('base64').replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

let cached = { token: '', until: 0 };
async function accessToken() {
  if (cached.token && Date.now() < cached.until) return cached.token;
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = account.token_uri || 'https://oauth2.googleapis.com/token';
  const head = b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = b64url(JSON.stringify({ iss: account.client_email, scope: SCOPE, aud: tokenUri, iat: now, exp: now + 3600 }));
  const signature = createSign('RSA-SHA256').update(`${head}.${claims}`).sign(account.private_key);
  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${head}.${claims}.${b64url(signature)}` }),
    signal: AbortSignal.timeout(15_000),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok || !body.access_token) throw new Error(`Google recusou a conta de serviço (${res.status}${body.error ? `: ${body.error}` : ''}).`);
  cached = { token: body.access_token, until: Date.now() + (Number(body.expires_in ?? 3600) - 120) * 1000 };
  return cached.token;
}

/** Por que não dá para renomear/excluir dentro da pasta principal (null = está tudo certo). Vale por 1 minuto. */
let problemCache = { at: 0, value: null };
export async function editProblem(rootId) {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT) return 'falta a variável GOOGLE_SERVICE_ACCOUNT no Easypanel.';
  if (!account) return `a variável GOOGLE_SERVICE_ACCOUNT no Easypanel está errada: ${describePaste(process.env.GOOGLE_SERVICE_ACCOUNT)}.`;
  if (problemCache.at && Date.now() - problemCache.at < 60_000) return problemCache.value;
  let value = null;
  try {
    const res = await fetch(`${DRIVE}/files/${encodeURIComponent(rootId)}?supportsAllDrives=true&fields=capabilities(canEdit)`, {
      headers: { Authorization: `Bearer ${await accessToken()}` },
      signal: AbortSignal.timeout(15_000),
    });
    const detail = await res.text();
    if (/has not been used|SERVICE_DISABLED|accessNotConfigured/i.test(detail)) value = 'a Google Drive API está desativada no projeto da conta de serviço.';
    else if (res.status === 404 || res.status === 403 || (res.ok && !JSON.parse(detail).capabilities?.canEdit)) value = `compartilhe a pasta principal do Drive com ${account.client_email} como Editor.`;
    else if (!res.ok) value = `Google Drive ${res.status}: ${detail.slice(0, 200)}`;
  } catch (e) {
    value = e instanceof Error ? e.message : String(e);
  }
  problemCache = { at: Date.now(), value };
  return value;
}

/** Nome digitado → nome de arquivo seguro, mantendo a extensão do original. */
export function cleanFileName(typed, original) {
  const ext = /\.[a-z0-9]{2,5}$/i.exec(original ?? '')?.[0] ?? '';
  const base = String(typed ?? '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(new RegExp(`${ext.replace('.', '\\.')}$`, 'i'), '')
    .slice(0, 120)
    .trim();
  return base ? base + ext : '';
}

/** Renomeia o arquivo no Drive. */
export async function renameFile(id, name) {
  const res = await fetch(`${DRIVE}/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id,name`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name }),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.status === 403 || res.status === 404) {
    throw new Error(`Sem permissão para renomear: compartilhe a pasta do Drive com ${account.client_email} como Editor.`);
  }
  if (!res.ok) throw new Error(`Google Drive ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return (await res.json()).name;
}

/**
 * Manda para a lixeira do Drive (a pasta vai com tudo o que tem dentro). O Google só deixa o DONO fazer isso;
 * a conta de serviço é Editora, então para pastas criadas pela conta do Estúdio a resposta é 403 e quem chama
 * esconde a pasta (hideFile) em vez de apagar.
 */
export async function trashFile(id) {
  const res = await fetch(`${DRIVE}/files/${encodeURIComponent(id)}?supportsAllDrives=true&fields=id`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
    signal: AbortSignal.timeout(15_000),
  });
  if (res.ok) return true;
  if (res.status === 403 || res.status === 404) return false;
  throw new Error(`Google Drive ${res.status}: ${(await res.text()).slice(0, 200)}`);
}

/** Lê o corpo JSON de um POST (pequeno). */
export function readJson(req, limit = 4096) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const parts = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('pedido grande demais')); req.destroy(); return; }
      parts.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8') || '{}')); } catch { reject(new Error('pedido inválido')); }
    });
    req.on('error', reject);
  });
}
