import { spawn, type ChildProcess } from 'node:child_process';
import { chmod, mkdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { RemoteState } from '../../src/types/studio';

/** Endereço público que o túnel rápido da Cloudflare recebe (muda a cada vez que liga). */
const PUBLIC_URL = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/;
const READY = /Registered tunnel connection/;
const START_TIMEOUT_MS = 60000;
const MAX_RESTARTS = 3;

export interface FixedTunnel {
  token: string;
  url: string;
  /** Certificado do servidor dos celulares (PEM), para o cloudflared confiar nele. */
  certificate?: string;
}

/**
 * Celulares de outra rede (4G, outro Wi‑Fi): liga um túnel rápido da Cloudflare até o servidor local dos
 * celulares. Não precisa de conta nem de domínio; o endereço é aleatório e só serve com o código do link.
 * O programa (cloudflared) é baixado na primeira vez para a pasta do app.
 */
export class RemoteTunnel {
  private child: ChildProcess | null = null;
  private wanted = false;
  private restarts = 0;
  state: RemoteState = { state: 'desligado', url: null, message: null };

  constructor(private dir: string, private log: (line: string) => void, private onChange: () => void) {}

  private set(next: RemoteState): void {
    this.state = next;
    this.onChange();
  }

  private get binary(): string {
    return join(this.dir, 'cloudflared');
  }

  /** Baixa o cloudflared oficial (GitHub da Cloudflare) se ainda não estiver na pasta do app. */
  private async ensureBinary(): Promise<void> {
    try {
      if ((await stat(this.binary)).size > 1_000_000) return;
    } catch {
      // Ainda não baixado.
    }
    this.set({ state: 'preparando', url: null, message: 'Baixando o túnel da Cloudflare (só na primeira vez)…' });
    await mkdir(this.dir, { recursive: true });
    const arch = process.arch === 'arm64' ? 'arm64' : 'amd64';
    const response = await fetch(`https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-darwin-${arch}.tgz`);
    if (!response.ok) throw new Error(`Não foi possível baixar o túnel (HTTP ${response.status}).`);
    const archive = join(this.dir, 'cloudflared.tgz');
    await writeFile(archive, Buffer.from(await response.arrayBuffer()));
    await new Promise<void>((resolve, reject) => {
      const tar = spawn('/usr/bin/tar', ['-xzf', archive, '-C', this.dir]);
      tar.on('error', reject);
      tar.on('close', (code) => (code === 0 ? resolve() : reject(new Error('Não foi possível abrir o arquivo do túnel.'))));
    });
    await rm(archive, { force: true });
    await chmod(this.binary, 0o755);
  }

  /**
   * Túnel fixo (domínio próprio): o túnel foi criado no painel da Cloudflare (Zero Trust › Tunnels) e aponta
   * o endereço público para https://localhost:<porta> deste Mac. Aqui só se liga com o token dele.
   */
  private fixed: FixedTunnel | null = null;

  async start(port: number, fixed: FixedTunnel | null = null): Promise<void> {
    this.wanted = true;
    this.restarts = 0;
    this.fixed = fixed;
    if (this.child) return;
    await this.launch(port);
  }

  private async launch(port: number): Promise<void> {
    try {
      await this.ensureBinary();
    } catch (e) {
      this.set({ state: 'erro', url: null, message: e instanceof Error ? e.message : String(e) });
      this.wanted = false;
      return;
    }
    if (!this.wanted || this.child) return;
    this.set({ state: 'preparando', url: null, message: this.fixed ? `Ligando o túnel fixo (${this.fixed.url.replace(/^https:\/\//, '')})…` : 'Abrindo o endereço público…' });
    const fixed = this.fixed;
    // Só aqui a pasta existe com certeza (computador novo: é criada ao baixar o cloudflared). Sem o arquivo, o
    // cloudflared fecha na hora com --origin-ca-pool; se não der para gravar, segue só com --no-tls-verify.
    let caFile: string | null = null;
    if (fixed?.certificate) {
      const file = join(this.dir, 'estudio-origem.pem');
      try {
        await mkdir(this.dir, { recursive: true });
        await writeFile(file, fixed.certificate, { encoding: 'utf8', mode: 0o600 });
        caFile = file;
      } catch (e) {
        this.log(`túnel fixo: certificado não gravado (${e instanceof Error ? e.message : String(e)})`);
      }
      if (!this.wanted || this.child) return;
    }
    // Túnel rápido: o servidor dos celulares usa certificado próprio; o túnel fala com ele sem conferir (é o próprio Mac).
    // Túnel fixo: o token vai pelo ambiente (não aparece na lista de processos); o destino é configurado no painel.
    // Túnel fixo: o certificado do servidor dos celulares é deste Mac. Se a rota do painel não tiver "No TLS Verify",
    // o cloudflared recusa (x509: unknown authority); estas opções são o padrão para a rota (o painel pode sobrepor).
    const args = fixed ? ['tunnel', '--no-autoupdate', '--no-tls-verify', ...(caFile ? ['--origin-ca-pool', caFile] : []), '--url', `https://127.0.0.1:${port}`, 'run'] : ['tunnel', '--no-autoupdate', '--url', `https://127.0.0.1:${port}`, '--no-tls-verify'];
    let lastError = '';
    const child = spawn(this.binary, args, { stdio: ['ignore', 'pipe', 'pipe'], env: fixed ? { ...process.env, TUNNEL_TOKEN: fixed.token } : process.env });
    this.child = child;
    let url: string | null = fixed?.url ?? null;
    let ready = false;
    const timer = setTimeout(() => {
      if (!ready && this.child === child) {
        this.log('túnel: não abriu a tempo');
        child.kill();
      }
    }, START_TIMEOUT_MS);
    let refused = false;
    let lastOriginLog = 0;
    const read = (chunk: Buffer) => {
      const text = chunk.toString();
      const problem = text.match(/(?:\bERR\b|failed to|error:)[^\n]*/i)?.[0];
      if (problem) lastError = (fixed ? problem.replaceAll(fixed.token, '•••') : problem).slice(0, 300);
      // Túnel fixo: a Cloudflare chega, mas não acha o Estúdio (rota do painel errada). Registra o motivo (no máx. 1/10 s).
      const originError = fixed ? text.match(/ERR[^\n]*(Unable to reach the origin|origin service|connection refused|x509|tls:|bad gateway)[^\n]*/i) : null;
      if (originError && Date.now() - lastOriginLog > 10_000) {
        lastOriginLog = Date.now();
        this.log(`túnel fixo não alcança o Estúdio: ${originError[0].replace(/^\S+\s+ERR\s*/, '').slice(0, 300)}`);
      }
      // Token errado ou túnel apagado no painel: o cloudflared tentaria para sempre. Para já e avisa.
      if (fixed && !ready && !refused && /Failed to get tunnel|Unauthorized|token is invalid|Invalid tunnel secret/i.test(text)) {
        refused = true;
        this.log('túnel fixo: a Cloudflare recusou o token');
        child.kill();
        return;
      }
      url ??= text.match(PUBLIC_URL)?.[0] ?? null;
      if (!ready && url && READY.test(text)) {
        ready = true;
        clearTimeout(timer);
        this.restarts = 0;
        this.log(`túnel ligado: ${url}`);
        this.set({ state: 'ligado', url, message: null });
      }
    };
    child.stdout?.on('data', read);
    child.stderr?.on('data', read);
    child.on('error', (e) => this.log(`túnel: ${e.message}`));
    child.on('close', (code) => {
      clearTimeout(timer);
      if (this.child !== child) return;
      this.child = null;
      if (!this.wanted) {
        this.set({ state: 'desligado', url: null, message: null });
        return;
      }
      this.log(`túnel caiu (código ${code ?? '?'})${!ready && lastError ? `: ${lastError}` : ''}`);
      if (fixed && !ready) {
        // Token errado/apagado não melhora tentando de novo.
        this.wanted = false;
        this.set({ state: 'erro', url: null, message: refused ? 'A Cloudflare recusou o token do túnel fixo. Copie de novo em Zero Trust › Networks › Tunnels › seu túnel › Configure.' : 'O túnel fixo não ligou. Confira a internet e o token (Zero Trust › Networks › Tunnels).' });
        return;
      }
      if (this.restarts < MAX_RESTARTS || fixed) {
        this.restarts++;
        this.set({ state: 'preparando', url: null, message: fixed ? 'O túnel fixo caiu; religando (o link continua o mesmo)…' : 'O endereço público caiu; abrindo outro (o link muda)…' });
        setTimeout(() => { if (this.wanted && !this.child) void this.launch(port); }, 2000);
      } else {
        this.wanted = false;
        this.set({ state: 'erro', url: null, message: 'Não foi possível manter o endereço público. Confira a internet e ligue de novo.' });
      }
    });
  }

  stop(): void {
    this.wanted = false;
    const child = this.child;
    this.child = null;
    child?.kill();
    this.set({ state: 'desligado', url: null, message: null });
  }
}
