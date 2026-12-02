import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LiveExtras } from '../../src/types/studio';
import { LiveExtrasWatcher } from './liveExtras';

const youtube = {
  state: async () => ({ id: 'principal', configured: true, connected: true, channel: { id: 'c1', title: 'Canal 1', thumbnail: null }, clientId: '' }),
  target: async () => ({ id: 'live1', title: 'Final', status: 'live' }),
  liveDetails: async () => ({ status: 'live', viewers: 10, likes: 3, chatId: null, health: 'good', issues: [] }),
  chatMessages: async () => ({ messages: [], next: null, waitMs: 8000 }),
} as never;

const flush = () => new Promise((r) => setImmediate(r));

describe('números da live com mais de um canal', () => {
  afterEach(() => vi.useRealTimers());

  it('traz os números de cada canal junto com os do principal', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let last: LiveExtras | null = null;
    const w = new LiveExtrasWatcher(youtube, (s) => { last = s; }, async () => [
      { id: 'principal', title: 'Canal 1', url: 'https://www.youtube.com/watch?v=live1', viewers: 10, likes: 3 },
      { id: 'b', title: 'Canal 2', url: 'https://www.youtube.com/watch?v=live2', viewers: 5, likes: null },
    ]);
    w.watch({ stats: true, chat: false });
    await flush(); await flush(); await flush();
    expect(last!.viewers).toBe(10);
    expect(last!.url).toBe('https://www.youtube.com/watch?v=live1');
    expect(last!.channels.map((c) => c.title)).toEqual(['Canal 1', 'Canal 2']);
    w.watch({ stats: false, chat: false });
  });

  it('com um canal só a lista fica vazia (sem gastar cota)', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    let last: LiveExtras | null = null;
    const w = new LiveExtrasWatcher(youtube, (s) => { last = s; });
    w.watch({ stats: true, chat: false });
    await flush(); await flush(); await flush();
    expect(last!.available).toBe(true);
    expect(last!.channels).toEqual([]);
    w.watch({ stats: false, chat: false });
  });
});
