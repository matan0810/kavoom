// Everything around the arena that is not the arena: the scoreboard and the
// buttons. A rail beside the arena on a big screen; on a small one a single
// strip with one menu button.

import type { GameUi } from '../../engine/game.ts';
import { game } from '../../engine/index.ts';
import { useT } from '../../state/SettingsContext.tsx';
import { Scoreboard } from './Scoreboard.tsx';
import { OutNote } from './OutNote.tsx';
import { WeakSignal } from './WeakSignal.tsx';

const MenuIcon = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
    <path
      d="M4 7h16M4 12h16M4 17h16"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
    />
  </svg>
);

interface Props {
  ui: GameUi;
  compact: boolean;
  onMenu: () => void;
  onPause: () => void;
  onResume: () => void;
  onSettings: () => void;
  onQuit: () => void;
}

export function GameHud({ ui, compact, onMenu, onPause, onResume, onSettings, onQuit }: Props) {
  const t = useT();
  const local = ui.mode === 'local';
  const pauseClick = () =>
    ui.paused ? onResume() : ui.state === 'roundEnd' ? game.startRound() : onPause();

  return (
    <aside className="side">
      <div className="side-head">
        <strong className="brand" dir="ltr">
          KAVOOM
        </strong>
        {!compact && ui.weak && <WeakSignal />}
        <span className="round-label">{t('round', ui.roundNo)}</span>
      </div>
      <Scoreboard players={ui.players} me={ui.me} />
      <p className="hint target">{t('target', ui.target, ui.lead === 2)}</p>
      {!compact && <OutNote ui={ui} />}
      <div className="side-actions">
        {compact && ui.weak && <WeakSignal />}
        {compact ? (
          <button
            type="button"
            className="btn icon"
            aria-label={local ? t('pause') : t('gameMenu')}
            onClick={onMenu}
          >
            <MenuIcon />
          </button>
        ) : (
          <>
            {local && (
              <button type="button" className="btn" onClick={pauseClick}>
                {ui.paused ? t('resume') : t('pause')}
              </button>
            )}
            <button type="button" className="btn" onClick={onSettings}>
              {t('settings')}
            </button>
            <button type="button" className="btn" onClick={onQuit}>
              {local ? t('menu') : t('leave')}
            </button>
          </>
        )}
      </div>
    </aside>
  );
}
