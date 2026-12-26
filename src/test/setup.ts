import "@testing-library/jest-dom";
import { afterEach } from "vitest";

// Die Auitekt-Tests rechnen minutenlang am Stück. Ohne eine Pause dazwischen kommt die Antwort des Prüfwerkzeugs nie an, und
// der Lauf endet rot («Timeout calling onTaskUpdate»), obwohl jeder Test grün ist. Vor jeder gestellten Uhr geholt.
const pause = globalThis.setTimeout;
afterEach(() => new Promise<void>(fertig => { pause(fertig, 0); }));

Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});
