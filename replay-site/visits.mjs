// Contador de /todas: quantos IPs diferentes abriram cada pasta.
// Guarda só um código embaralhado do IP (nunca o IP), uma linha por pasta+visitante, em DATA_DIR/aberturas.txt. O
// arquivo só cresce por acréscimo, então dois servidores ao mesmo tempo (durante um deploy) não se atrapalham.
// No Easypanel a pasta /data precisa ser um volume (Montagens › Volume); sem isso a contagem zera a cada deploy.
import { createHmac, randomBytes } from 'node:crypto';
import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isIP } from 'node:net';
import { join } from 'node:path';

const DIR = process.env.DATA_DIR || '/data';
const FILE = join(DIR, 'aberturas.txt');
const seen = new Map(); // pasta -> Set de visitantes

let salt = randomBytes(16).toString('hex');
let writable = true;
try {
  mkdirSync(DIR, { recursive: true });
  try { writeFileSync(join(DIR, 'sal.txt'), salt, { flag: 'wx' }); } catch (e) { if (e.code !== 'EEXIST') throw e; }
  salt = readFileSync(join(DIR, 'sal.txt'), 'utf8') || salt;
} catch (e) {
  writable = false;
  console.warn('[contador] sem onde gravar:', e.message);
}

const add = (folder, who) => {
  if (!seen.has(folder)) seen.set(folder, new Set());
  const set = seen.get(folder);
  return set.size !== set.add(who).size;
};
try {
  for (const line of readFileSync(FILE, 'utf8').split('\n')) {
    const [folder, who] = line.split(' ');
    if (folder && who) add(folder, who);
  }
} catch { /* ainda não existe */ }

/** A contagem sobrevive a um deploy? (a pasta é um volume montado) */
export const visitsPersist = writable && (() => {
  try { return readFileSync('/proc/self/mountinfo', 'utf8').split('\n').some((l) => l.split(' ')[4] === DIR); } catch { return false; }
})();

/** IP de quem pediu: o último do X-Forwarded-For é o que o proxy do Easypanel viu (os anteriores dá para inventar). */
export function clientIp(req) {
  const fwd = String(req.headers['x-forwarded-for'] ?? '').split(',').pop().trim();
  return (isIP(fwd) ? fwd : req.socket.remoteAddress ?? '').replace(/^::ffff:/i, '');
}
/** IP interno do servidor: sinal de que o proxy não está passando o IP do visitante. */
export const isInternal = (ip) => /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd])/i.test(ip);

/** IPv6: o mesmo aparelho troca o final do endereço toda hora; vale só a rede (/64). */
export function network(ip) {
  if (isIP(ip) !== 6) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const h = head ? head.split(':') : [];
  const t = tail ? tail.split(':') : [];
  const full = tail === undefined ? h : [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return full.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':');
}

export function countVisit(folder, ip) {
  if (!ip) return;
  const who = createHmac('sha256', salt).update(network(ip)).digest('base64url').slice(0, 16);
  if (!add(folder, who) || !writable) return;
  try { appendFileSync(FILE, `${folder} ${who}\n`); } catch (e) { console.warn('[contador]', e.message); }
}

/** IPs diferentes que abriram alguma destas pastas. */
export const visitors = (...folders) => new Set(folders.flatMap((f) => [...(seen.get(f) ?? [])])).size;
