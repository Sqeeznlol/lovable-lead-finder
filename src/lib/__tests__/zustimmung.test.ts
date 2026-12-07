import { beforeEach, describe, expect, it } from 'vitest';
import { darfWerben, setzeZustimmung, zustimmung } from '../zustimmung';

describe('Cookie-Zustimmung', () => {
  beforeEach(() => localStorage.clear());
  it('fragt, solange nichts gewählt ist', () => {
    expect(zustimmung()).toBeNull();
    expect(darfWerben()).toBe(false);
  });
  it('Werbung nur nach «Einverstanden»', () => {
    setzeZustimmung('noetig');
    expect(darfWerben()).toBe(false);
    setzeZustimmung('alle');
    expect(darfWerben()).toBe(true);
  });
  it('fragt nach einem Jahr neu und nach «Cookie-Einstellungen» sofort', () => {
    const t = Date.UTC(2026, 10, 15);
    setzeZustimmung('alle', t);
    expect(zustimmung(t + 364 * 864e5)).toBe('alle');
    expect(zustimmung(t + 366 * 864e5)).toBeNull();
    setzeZustimmung(null);
    expect(zustimmung()).toBeNull();
  });
  it('übersteht Unsinn im Speicher', () => {
    localStorage.setItem('pc-zustimmung', '{kaputt');
    expect(zustimmung()).toBeNull();
    localStorage.setItem('pc-zustimmung', JSON.stringify({ wahl: 'alles', am: Date.now() }));
    expect(zustimmung()).toBeNull();
  });
});

describe('Meta-Pixel nur mit Zustimmung', () => {
  // 7. Dezember, Julian: «für die Checker mache Facebook weiter». Meta kennt keine Meldung ohne Kennung:
  // ohne «Einverstanden» geht keine Anfrage an Meta, und nur meta-pixel.ts lädt das Pixel.
  it('nur meta-pixel.ts lädt das Pixel, und es fragt vorher nach der Zustimmung', async () => {
    const fs = await import('node:fs');
    const alle = (fs.readdirSync('src', { recursive: true }) as string[]).filter(p => /\.tsx?$/.test(p) && !p.includes('__tests__'));
    expect(alle.filter(p => /connect\.facebook\.net|fbq\(/.test(fs.readFileSync(`src/${p}`, 'utf8')))).toEqual(['lib/meta-pixel.ts']);
    const code = fs.readFileSync('src/lib/meta-pixel.ts', 'utf8');
    expect(code).toMatch(/if \(geladen \|\| typeof window === 'undefined' \|\| !darfWerben\(\)\) return;/);
    expect(code).toMatch(/if \(!PIXEL_ID \|\| typeof window === 'undefined' \|\| !darfWerben\(\)\) return;/);
  });

  it('ohne Zustimmung entsteht kein Skript von Meta, mit Zustimmung genau eines', async () => {
    const { vi } = await import('vitest');
    vi.resetModules();
    vi.stubEnv('VITE_META_PIXEL_ID', '123456789012345');
    const m = await import('../meta-pixel');
    const skripte = () => [...document.querySelectorAll('script')].filter(s => s.src.includes('connect.facebook.net')).length;
    m.metaBeobachten();
    m.pixel('Lead');
    expect(skripte()).toBe(0);
    setzeZustimmung('alle');
    expect(skripte()).toBe(1);
    m.pixel('Lead', { marke: 'hauschecker' });
    const f = (window as unknown as { fbq: { queue: unknown[][] } }).fbq;
    expect(f.queue.map(a => a.slice(0, 2))).toEqual([['consent', 'grant'], ['init', '123456789012345'], ['track', 'PageView'], ['track', 'Lead']]);
    vi.unstubAllEnvs();
  });

  it('die Kennung des Klicks wird zum Cookie _fbc in Metas Format, ein vorhandenes bleibt', async () => {
    const { fbcWert } = await import('../meta-pixel');
    expect(fbcWert('AbC123', '', 1765000000000)).toBe('fb.1.1765000000000.AbC123');
    expect(fbcWert('AbC123', 'a=1; _fbc=fb.1.1.alt')).toBeNull();
    expect(fbcWert(undefined, '')).toBeNull();
  });
});
