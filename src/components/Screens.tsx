import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Monitor } from 'lucide-react';
import type { StreamSpec } from '../devices/mediaPool';
import { usePooledStream } from '../devices/pool';
import { drawFit } from '../program/fit';
import { FrameReader } from '../program/frames';
import type { Compositor } from '../program/compositor';
import type { DisplayInfo, ScreenAssignment, VideoSettings } from '../types/studio';

/** Telas ligadas ao Mac; atualiza quando um monitor entra, sai ou muda de resolução. */
export function useDisplays(): DisplayInfo[] {
  const [list, setList] = useState<DisplayInfo[]>([]);
  useEffect(() => {
    let alive = true;
    const load = () => void window.studio.listDisplays().then((l) => { if (alive) setList(l); }, () => undefined);
    load();
    const off = window.studio.onDisplaysChanged(load);
    return () => { alive = false; off(); };
  }, []);
  return list;
}

/** Tela da lista que corresponde a uma escolha salva (pelo id; se o macOS trocou o id, pelo nome). */
export function displayOf(assignment: ScreenAssignment, displays: DisplayInfo[]): DisplayInfo | null {
  return displays.find((d) => d.id === assignment.display) ?? displays.find((d) => d.name === assignment.name && !displays.some((x) => x.id === assignment.display)) ?? null;
}

interface ButtonProps {
  /** 'programa' ou 'dispositivo:<nome normalizado>'. */
  target: string;
  /** Nome do que vai para a tela (Programa, nome da câmera…). */
  label: string;
  displays: DisplayInfo[];
  screens: ScreenAssignment[];
  /** O que mostrar em uma tela; null = desliga a tela. */
  onChange: (display: DisplayInfo, target: string | null) => void;
  /** Nome do que outra coisa está mostrando naquela tela (para avisar que vai trocar). */
  nameOf: (target: string) => string;
  className?: string;
  disabled?: boolean;
}

/**
 * Ícone de monitor: abre a lista de telas com uma caixa de seleção em cada.
 * Marcar = esta imagem passa a aparecer em tela cheia naquela tela (no lugar do que estava lá).
 */
export function ScreenButton(p: ButtonProps) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const shown = p.screens.filter((s) => s.target === p.target).map((s) => displayOf(s, p.displays)).filter(Boolean);
  const on = shown.length > 0;

  useLayoutEffect(() => {
    if (!open || !button.current) return;
    // Posição fixa na tela: a lista não fica cortada dentro da miniatura nem do painel.
    const r = button.current.getBoundingClientRect();
    const width = 300;
    const left = Math.min(Math.max(8, r.right - width), window.innerWidth - width - 8);
    const height = menu.current?.offsetHeight ?? 200;
    const top = r.bottom + 6 + height > window.innerHeight - 8 ? Math.max(8, r.top - 6 - height) : r.bottom + 6;
    setPos({ left, top });
  }, [open, p.displays.length]);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('pointerdown', close, true);
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('pointerdown', close, true); window.removeEventListener('keydown', key); };
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className={`icon-btn ${p.className ?? ''} ${on ? 'icon-btn-on' : ''}`}
        disabled={p.disabled}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        aria-label={`Mostrar ${p.label} em outra tela`}
        title={on ? `Em ${shown.length} tela(s): clique para escolher as telas` : 'Mostrar em outra tela (monitor)'}
      >
        <Monitor size={14} />
      </button>
      {open && createPortal(
        <div ref={menu} className="menu screen-menu" role="menu" style={{ position: 'fixed', left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}>
          <div className="screen-menu-title">Mostrar <strong>{p.label}</strong> em:</div>
          {p.displays.length === 0 && <p className="screen-menu-empty">Nenhuma tela encontrada.</p>}
          {p.displays.map((d) => {
            const current = p.screens.find((s) => displayOf(s, p.displays)?.id === d.id);
            const checked = current?.target === p.target;
            const other = current && !checked ? p.nameOf(current.target) : null;
            return (
              <label key={d.id} className="screen-menu-item" role="menuitemcheckbox" aria-checked={checked}>
                <input type="checkbox" checked={checked} onChange={(e) => p.onChange(d, e.target.checked ? p.target : null)} />
                <span className="screen-menu-name">
                  <strong>{d.name}</strong>
                  <small>
                    {d.width}×{d.height}
                    {d.studio ? ' · tela do Estúdio (cobre o app; Esc fecha)' : d.primary ? ' · principal' : ''}
                    {other ? ` · agora: ${other}` : ''}
                  </small>
                </span>
                {checked && <Check size={13} />}
              </label>
            );
          })}
          <p className="screen-menu-hint">Uma tela mostra uma imagem por vez; a mesma imagem pode ir para várias telas. Na tela extra, Esc desliga.</p>
        </div>,
        document.body,
      )}
    </>
  );
}

/** O que cada tela ligada mostra, já resolvido pelo App. */
export type ScreenContent =
  | { kind: 'programa' }
  | { kind: 'dispositivo'; name: string; spec: StreamSpec | null; settings?: VideoSettings };

interface OutputsProps {
  outputs: { display: DisplayInfo; target: string; content: ScreenContent }[];
  compositor: Compositor;
  /** A tela foi fechada por fora (Esc, ⌘W): desliga a escolha. */
  onClosed: (display: DisplayInfo) => void;
}

/** Janelas em tela cheia nas outras telas. Cada uma fica aberta enquanto a escolha existir. */
export function ScreenOutputs({ outputs, compositor, onClosed }: OutputsProps) {
  return (
    <>
      {outputs.map((o) => (
        <ScreenWindow key={o.display.id} display={o.display} content={o.content} contentKey={o.target} compositor={compositor} onClosed={onClosed} />
      ))}
    </>
  );
}

/** Janelas das telas abertas agora (id da tela → janela). */
const openScreens = new Map<string, Window>();
(window as unknown as { __telas: Map<string, Window> }).__telas = openScreens;

function ScreenWindow({ display, content, contentKey, compositor, onClosed }: { display: DisplayInfo; content: ScreenContent; contentKey: string; compositor: Compositor; onClosed: (display: DisplayInfo) => void }) {
  const [win, setWin] = useState<Window | null>(null);
  const closedRef = useRef(onClosed);
  closedRef.current = onClosed;

  useEffect(() => {
    const w = window.open('about:blank', `tela:${display.id}`, 'popup');
    if (!w) {
      window.studio.liveLog(`tela ${display.name}: a janela não abriu`);
      return;
    }
    let closing = false;
    const doc = w.document;
    doc.title = `Estúdio ao Vivo · ${display.name}`;
    Object.assign(doc.documentElement.style, { background: '#000', height: '100%' });
    Object.assign(doc.body.style, { margin: '0', background: '#000', height: '100%', overflow: 'hidden', cursor: 'none' });
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') closedRef.current(display); };
    doc.addEventListener('keydown', key);
    // Fechada por fora (⌘W, tela desligada): desliga a escolha.
    const watch = setInterval(() => {
      if (w.closed && !closing) {
        clearInterval(watch);
        closedRef.current(display);
      }
    }, 500);
    setWin(w);
    // Para os testes automáticos conferirem o que a tela mostra.
    openScreens.set(display.id, w);
    window.studio.liveLog(`tela ${display.name} ligada`);
    return () => {
      closing = true;
      clearInterval(watch);
      openScreens.delete(display.id);
      setWin(null);
      if (!w.closed) w.close();
    };
  }, [display.id, display.name]);

  if (!win) return null;
  return content.kind === 'programa'
    ? <ProgramOnScreen key={contentKey} win={win} compositor={compositor} />
    : <DeviceOnScreen key={contentKey} win={win} content={content} />;
}

/** Canvas que ocupa a janela da tela inteira, desenhado a cada quadro da própria tela. */
function useScreenCanvas(win: Window, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  const paintRef = useRef(paint);
  paintRef.current = paint;
  useEffect(() => {
    const doc = win.document;
    const canvas = doc.createElement('canvas');
    Object.assign(canvas.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', display: 'block' });
    doc.body.appendChild(canvas);
    const ctx = canvas.getContext('2d', { alpha: false })!;
    let frame = 0;
    const tick = () => {
      if (win.closed) return;
      const dpr = win.devicePixelRatio || 1;
      const w = Math.round(win.innerWidth * dpr);
      const h = Math.round(win.innerHeight * dpr);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      ctx.fillStyle = '#000';
      ctx.fillRect(0, 0, w, h);
      paintRef.current(ctx, w, h);
      frame = win.requestAnimationFrame(tick);
    };
    frame = win.requestAnimationFrame(tick);
    return () => {
      if (!win.closed) win.cancelAnimationFrame(frame);
      canvas.remove();
    };
  }, [win]);
}

function ProgramOnScreen({ win, compositor }: { win: Window; compositor: Compositor }) {
  useScreenCanvas(win, (ctx, w, h) => {
    // compositor.canvas é lido a cada quadro: se o programa recriar o canvas, a tela segue o novo.
    const source = compositor.canvas;
    drawFit(ctx, source, source.width, source.height, { x: 0, y: 0, w, h });
  });
  return null;
}

function DeviceOnScreen({ win, content }: { win: Window; content: Extract<ScreenContent, { kind: 'dispositivo' }> }) {
  const pooled = usePooledStream(content.spec);
  const track = pooled.stream?.getVideoTracks()[0] ?? null;
  const reader = useRef<FrameReader | null>(null);
  useEffect(() => {
    if (!track) return;
    const created = new FrameReader(track);
    reader.current = created;
    return () => {
      created.stop();
      if (reader.current === created) reader.current = null;
    };
  }, [track]);
  useScreenCanvas(win, (ctx, w, h) => {
    const video = reader.current?.latest;
    if (video) {
      drawFit(ctx, video, video.videoWidth, video.videoHeight, { x: 0, y: 0, w, h }, content.settings);
      return;
    }
    ctx.fillStyle = '#888';
    ctx.font = `600 ${Math.round(h / 24)}px -apple-system, "Helvetica Neue", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${content.name} · ${pooled.status === 'abrindo' ? 'abrindo…' : 'sem sinal'}`, w / 2, h / 2);
  });
  return null;
}
