// The playing field: the canvas the engine draws on, plus the countdown number
// and the "round over" banner on top of it.
//
// On a tall screen (a phone held upright) the arena is drawn turned 90 degrees;
// see engine/layout.ts.

import { useEffect, useRef, useState } from 'react';
import type { GameUi } from '../../engine/game.ts';
import { game, input } from '../../engine/index.ts';
import { fitArena, type ArenaSize } from '../../engine/layout.ts';
import { useAnimationFrame } from '../../hooks/useAnimationFrame.ts';
import { useT } from '../../state/SettingsContext.tsx';

export function Arena({ ui, touchHint }: { ui: GameUi; touchHint: boolean }) {
  const t = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState<ArenaSize>({ w: 0, h: 0, rotated: false });

  useEffect(() => {
    const box = wrap.current;
    if (!box) return undefined;
    const measure = () => setSize(fitArena(box.clientWidth, box.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!wrap.current) return undefined;
    game.renderer.attach(canvas.current);
    const unbind = input.bindTouch(wrap.current);
    return () => {
      unbind();
      game.renderer.attach(null);
    };
  }, []);

  useEffect(() => {
    game.renderer.rotated = size.rotated;
  }, [size.rotated]);

  useAnimationFrame((dt) => game.frame(dt));

  const { banner } = ui;
  const winner = banner ? ui.players[banner.winner] : undefined;

  return (
    <div className="arena-wrap" ref={wrap}>
      <div className="arena-box" style={{ width: size.w, height: size.h }}>
        <canvas ref={canvas} className="arena" />
        {ui.count > 0 && <div className="count">{ui.count}</div>}
        {banner && (
          <div className="banner" style={winner ? { color: winner.color } : undefined}>
            {winner ? t('roundOf', winner.name) : t('draw')}
            <small>{ui.mode === 'local' && !touchHint ? t('spaceNext') : t('nextSoon')}</small>
          </div>
        )}
      </div>
    </div>
  );
}
