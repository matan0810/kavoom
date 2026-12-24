// A power-up drawn exactly as it appears on the arena, for the rules.

import { useEffect, useRef } from 'react';
import type { Powerup } from '../../../shared/config.ts';
import { drawPowerupIcon } from '../../engine/renderer.ts';

const SIZE = 36; // CSS pixels

export function PowerupIcon({ def }: { def: Powerup }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    canvas.current.width = Math.round(SIZE * ratio);
    canvas.current.height = Math.round(SIZE * ratio);
    drawPowerupIcon(canvas.current, def);
  }, [def]);
  return <canvas ref={canvas} className="pu-icon" width={SIZE} height={SIZE} aria-hidden="true" />;
}
