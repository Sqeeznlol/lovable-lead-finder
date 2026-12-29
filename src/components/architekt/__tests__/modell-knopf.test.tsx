/** Der Knopf «3D-Modell» steht erst da, wenn das fertige Modell gemessen ist (26. Dezember; sechste Abnahme: 66 von 66 falsch, nichts prüfte es). */
import { render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import type { Bauprojekt } from '@/lib/architekt/projekt/typen';
import type { Variante } from '@/lib/architekt/typen';
import { ModellKnopf } from '../ModellKnopf';

vi.mock('@/lib/architekt/huelle-weiche', () => ({ HUELLE_GEPRUEFT: true, STADT_GEPRUEFT: true }));
const gemessen = vi.hoisted(() => vi.fn<() => ArrayBuffer | null>());
vi.mock('@/lib/architekt/modellpruefung-lauf', () => ({ modellGemessen: gemessen }));
const p = (frei: boolean) => ({ haeuser: [], freigabe: { frei, gruende: [] } }) as unknown as Bauprojekt, v = { ort: null, baufeld: { grundstueck: [] } } as unknown as Variante;
beforeEach(() => gemessen.mockReset());

it('bestanden: Knopf; durchgefallen oder abgestürzt: keiner; ohne Freigabe wird gar nicht gebaut', async () => {
  gemessen.mockReturnValue(new ArrayBuffer(8));
  const a = render(<ModellKnopf projekt={p(true)} variante={v} name="Test" />);
  expect(await screen.findByRole('button', { name: /3D-Modell/ }, { timeout: 5000 })).toBeTruthy();
  a.unmount();
  for (const m of [() => null, () => { throw new Error('kaputt'); }]) {
    gemessen.mockReset().mockImplementation(m);
    const b = render(<ModellKnopf projekt={p(true)} variante={v} name="Test" />);
    await vi.waitFor(() => expect(gemessen).toHaveBeenCalled(), { timeout: 5000 });
    await new Promise(r => setTimeout(r, 20));
    expect(screen.queryByRole('button')).toBeNull();
    b.unmount();
  }
  gemessen.mockReset();
  render(<ModellKnopf projekt={p(false)} variante={v} name="Test" />);
  await new Promise(r => setTimeout(r, 600));
  expect(gemessen).not.toHaveBeenCalled();
  expect(screen.queryByRole('button')).toBeNull();
}, 30_000);

it('rechnet die Studie noch, steht «3D-Modell folgt» gesperrt da, und gemessen wird erst danach (28. Dezember)', async () => {
  gemessen.mockReturnValue(new ArrayBuffer(8));
  const projekt = p(true), a = render(<ModellKnopf folgt projekt={projekt} variante={v} name="Test" />);
  expect((screen.getByRole('button', { name: '3D-Modell folgt' }) as HTMLButtonElement).disabled).toBe(true);
  await new Promise(r => setTimeout(r, 600));
  expect(gemessen).not.toHaveBeenCalled();
  a.rerender(<ModellKnopf projekt={projekt} variante={v} name="Test" />);
  expect(((await screen.findByRole('button', { name: /3D-Modell \(\.glb\)/ }, { timeout: 5000 })) as HTMLButtonElement).disabled).toBe(false);
}, 30_000);
