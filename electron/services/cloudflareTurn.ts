import type { IceServer } from './phoneServer';

/** Chave TURN da Cloudflare (Realtime › TURN): id da chave e o token da API dela. */
export interface TurnKey {
  keyId: string;
  token: string;
}

const API = 'https://rtc.live.cloudflare.com/v1/turn/keys';
/** Credenciais valem 24 h; renovamos com 2 h de folga (uma live nunca pega credencial vencendo no meio). */
const TTL_S = 86400;
const RENEW_BEFORE_MS = 2 * 3600 * 1000;

export const validTurnKey = (k: TurnKey) => /^[A-Za-z0-9_-]{8,128}$/.test(k.keyId) && /^[A-Za-z0-9_.-]{16,300}$/.test(k.token);

/**
 * TURN da Cloudflare para celulares no 4G/5G: a operadora quase sempre bloqueia a conexão direta (CGNAT), e o vídeo
 * passa pelo servidor da Cloudflare mais próximo (São Paulo). Só é usado (e cobrado) quando a conexão direta falha.
 */
export class CloudflareTurn {
  private cache: { key: string; servers: IceServer[]; until: number } | null = null;

  async servers(key: TurnKey): Promise<IceServer[]> {
    const id = `${key.keyId}:${key.token.slice(-6)}`;
    if (this.cache && this.cache.key === id && Date.now() < this.cache.until) return this.cache.servers;
    const res = await fetch(`${API}/${encodeURIComponent(key.keyId)}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: TTL_S }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.status === 401 || res.status === 403 || res.status === 404) throw new Error('A Cloudflare recusou a chave TURN (confira o ID e o token).');
    if (!res.ok) throw new Error(`Cloudflare TURN: HTTP ${res.status}`);
    const body = (await res.json()) as { iceServers?: unknown };
    const servers = parseIceServers(body.iceServers);
    if (!servers.some((s) => s.username)) throw new Error('A Cloudflare não devolveu servidor TURN.');
    this.cache = { key: id, servers, until: Date.now() + TTL_S * 1000 - RENEW_BEFORE_MS };
    return servers;
  }

  forget(): void {
    this.cache = null;
  }
}

/** Aceita lista ou objeto único; tira a porta 53 (o navegador bloqueia e a tentativa só atrasa a conexão). */
export function parseIceServers(value: unknown): IceServer[] {
  const list = Array.isArray(value) ? value : value && typeof value === 'object' ? [value] : [];
  const result: IceServer[] = [];
  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const v = item as Record<string, unknown>;
    const urls = (Array.isArray(v.urls) ? v.urls : [v.urls]).filter((u): u is string => typeof u === 'string' && /^(stun|turns?):[^\s]+$/.test(u) && !/:53(\?|$)/.test(u));
    if (urls.length === 0) continue;
    const username = typeof v.username === 'string' ? v.username : undefined;
    const credential = typeof v.credential === 'string' ? v.credential : undefined;
    result.push(username && credential ? { urls, username, credential } : { urls });
  }
  return result;
}
