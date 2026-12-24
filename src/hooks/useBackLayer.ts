// While `active` is true, the Back button calls onBack instead of leaving the page.
// See engine/backButton.ts for how the layers work.

import { useEffect, useRef } from 'react';
import { LEVELS, addLayer, removeLayer, type LevelName } from '../engine/backButton.ts';

interface Options {
  sticky?: boolean;
  level?: LevelName;
}

export function useBackLayer(
  active: boolean,
  onBack: () => void,
  { sticky = false, level = 'dialog' }: Options = {},
): void {
  const latest = useRef(onBack);
  latest.current = onBack;
  useEffect(() => {
    if (!active) return undefined;
    const layer = addLayer(() => latest.current(), sticky, LEVELS[level]);
    return () => removeLayer(layer);
  }, [active, sticky, level]);
}
