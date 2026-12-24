// Shown while a round goes on without this device: the place its player went out in, and
// that the bots left are being run faster. It keeps off the arena wherever there is room:
// in the rail on a wide screen (GameHud), over the steering buttons (useless until the
// next round) on a phone held upright (GameScreen).

import type { GameUi } from '../../engine/game.ts';
import { useT } from '../../state/SettingsContext.tsx';

export function OutNote({ ui }: { ui: GameUi }) {
  const t = useT();
  if (!ui.outPlace && !ui.fast) return null;
  return (
    <p className="out-note" role="status">
      {ui.outPlace > 0 && <strong>{t('outPlace', ui.outPlace)}</strong>}
      {ui.fast && <span>{t('fastForward')}</span>}
    </p>
  );
}
