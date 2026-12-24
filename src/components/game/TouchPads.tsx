// On-screen steering: a left and a right button for each human on this device,
// in that player's colour. With one human the two buttons are big thumb zones.

import { useEffect, useState } from 'react';
import type { UiPlayer } from '../../engine/game.ts';
import { input } from '../../engine/index.ts';
import type { Side } from '../../engine/input.ts';
import { useT } from '../../state/SettingsContext.tsx';
import { cssColor } from '../ui/cssColor.ts';

function PadButton({ player, side, name }: { player: number; side: Side; name: string }) {
  const t = useT();
  const [on, setOn] = useState(false);
  const set = (value: boolean) => {
    setOn(value);
    input.setPad(player, side, value);
  };
  return (
    <button
      type="button"
      className={`padbtn${on ? ' on' : ''}`}
      aria-label={`${name} ${t(side === 'l' ? 'left' : 'right')}`}
      onPointerDown={(e) => {
        e.preventDefault();
        set(true);
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          /* ignore */
        }
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
      onContextMenu={(e) => e.preventDefault()}
    >
      {side === 'l' ? '◀' : '▶'}
    </button>
  );
}

export function TouchPads({ owners, players }: { owners: number[]; players: UiPlayer[] }) {
  // Nothing may stay "held" after the buttons are gone.
  useEffect(() => () => input.pads.clear(), []);
  return (
    <div className="pads" dir="ltr">
      {players
        .filter((p) => owners.includes(p.index))
        .map(({ index, name, color }) => (
          <div key={index} className="pad" style={cssColor(color)}>
            <PadButton player={index} side="l" name={name} />
            <PadButton player={index} side="r" name={name} />
          </div>
        ))}
    </div>
  );
}
