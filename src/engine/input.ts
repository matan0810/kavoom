// Keyboard and touch state. Keys are tracked by event.code, so the physical
// position matters and the keyboard language does not.

import type { KeyPair } from '../../shared/config.ts';
import type { StringKey, Translate } from '../i18n/strings.ts';

export type Side = 'l' | 'r';

export class Input {
  readonly pads = new Map<number, Record<Side, number>>(); // by player index, set by the on-screen buttons
  private readonly down = new Set<string>();
  private readonly touch = new Map<number, number>(); // pointerId -> -1 | 1

  constructor() {
    window.addEventListener('keydown', (e) => this.down.add(e.code));
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => {
      this.down.clear();
      this.touch.clear();
      this.pads.clear();
    });
  }

  setPad(player: number, side: Side, on: boolean): void {
    const st = this.pads.get(player) ?? { l: 0, r: 0 };
    st[side] = on ? 1 : 0;
    this.pads.set(player, st);
  }

  padDir(player: number): number {
    const st = this.pads.get(player);
    return st ? st.r - st.l : 0;
  }

  // Left half of the element steers left, right half steers right.
  // Returns a function that removes the listeners again.
  bindTouch(el: HTMLElement): () => void {
    const side = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      return e.clientX < r.left + r.width / 2 ? -1 : 1;
    };
    const start = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return;
      this.touch.set(e.pointerId, side(e));
    };
    const end = (e: PointerEvent) => this.touch.delete(e.pointerId);
    const events = [
      ['pointerdown', start],
      ['pointerup', end],
      ['pointercancel', end],
      ['pointerleave', end],
    ] as const;
    for (const [name, fn] of events) el.addEventListener(name, fn);
    return () => {
      for (const [name, fn] of events) el.removeEventListener(name, fn);
      this.touch.clear();
    };
  }

  keys([left, right]: KeyPair): number {
    return (this.down.has(right) ? 1 : 0) - (this.down.has(left) ? 1 : 0);
  }

  touchDir(): number {
    let d = 0;
    for (const v of this.touch.values()) d += v;
    return Math.sign(d);
  }
}

const ARROWS: Record<string, string> = {
  ArrowLeft: '←',
  ArrowRight: '→',
  ArrowUp: '↑',
  ArrowDown: '↓',
};
const SYMBOLS: Record<string, string> = {
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Minus: '-',
  Equal: '=',
  Backslash: '\\',
  Backquote: '`',
  Enter: 'Enter',
  Tab: 'Tab',
};
// Keys whose name is a word: [strings.ts key for the side or the name, the key's own name].
const WORDS: Record<string, [word: StringKey, name: string]> = {
  Space: ['keySpace', ''],
  ShiftLeft: ['left', 'Shift'],
  ShiftRight: ['right', 'Shift'],
  ControlLeft: ['left', 'Ctrl'],
  ControlRight: ['right', 'Ctrl'],
  AltLeft: ['left', 'Alt'],
  AltRight: ['right', 'Alt'],
};

// Keys that already mean something in the game and cannot be steering keys.
export const RESERVED_KEYS = ['Space', 'Escape', 'Enter', 'Tab'];

// What to print on a key cap. t is the translate function, for the few keys named by a word.
export function keyLabel(code: string, t: Translate): string {
  const plain = ARROWS[code] ?? SYMBOLS[code];
  if (plain) return plain;
  const word = WORDS[code];
  if (word) return `${word[1]} ${t(word[0])}`.trim();
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
