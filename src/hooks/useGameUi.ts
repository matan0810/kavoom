// The part of the game the screen shows (state, scores, countdown...).
// The component re-renders whenever the engine publishes a new one.

import { useSyncExternalStore } from 'react';
import type { GameUi } from '../engine/game.ts';
import { game } from '../engine/index.ts';

export function useGameUi(): GameUi {
  return useSyncExternalStore(game.subscribe, game.getUi);
}
