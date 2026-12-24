// The dialogs that can cover the game: pause, quit or leave, settings, match end.
// GameScreen decides which one (if any) is open.

import type { GameUi } from '../../engine/game.ts';
import { game } from '../../engine/index.ts';
import type { OnlineRoom } from '../../hooks/useOnlineRoom.ts';
import { useT } from '../../state/SettingsContext.tsx';
import { Dialog, type DialogAction } from '../ui/Dialog.tsx';
import { SettingsDialog } from '../SettingsDialog.tsx';
import { RulesDialog } from '../RulesDialog.tsx';
import { Scoreboard } from './Scoreboard.tsx';

export type OpenDialog = 'pause' | 'quit' | 'settings' | 'rules';

function MatchEnd({ ui, online }: { ui: GameUi; online: OnlineRoom }) {
  const t = useT();
  const local = ui.mode === 'local';
  const hostCanStart = !local && online.isHost;
  const toMenu = () => game.stop(); // online this lands back in the room
  let actions: DialogAction[];
  if (local)
    actions = [
      { label: t('rematch'), onClick: () => game.rematch(), primary: true },
      { label: t('mainMenu'), onClick: toMenu },
    ];
  else if (hostCanStart)
    actions = [
      { label: t('rematch'), onClick: () => online.send({ t: 'start' }), primary: true },
      { label: t('backToRoom'), onClick: toMenu },
    ];
  else actions = [{ label: t('backToRoom'), onClick: toMenu, primary: true }];
  const text =
    t('afterRounds', ui.result?.rounds ?? 0) +
    (!local && !hostCanStart ? `. ${t('hostCanRematch')}` : '');
  return (
    <Dialog
      title={t('wonMatch', ui.players[ui.result?.champion ?? -1]?.name ?? '')}
      text={text}
      actions={actions}
      onClose={toMenu}
      escCloses={false}
    >
      <Scoreboard players={ui.players} me={ui.me} />
    </Dialog>
  );
}

interface Props {
  ui: GameUi;
  dialog: OpenDialog | null;
  online: OnlineRoom;
  showKeysHint: boolean;
  withSettings: boolean;
  onResume: () => void;
  onSettings: () => void;
  onRules: () => void;
  onCloseSide: () => void;
  onLeave: () => void;
}

export function GameDialogs({
  ui,
  dialog,
  online,
  showKeysHint,
  withSettings,
  onResume,
  onSettings,
  onRules,
  onCloseSide,
  onLeave,
}: Props) {
  const t = useT();
  const local = ui.mode === 'local';
  const settingsAction = { label: t('moreSettings'), onClick: onSettings };
  const rulesAction = { label: t('howTitle'), onClick: onRules };

  if (dialog === 'settings') return <SettingsDialog onClose={onCloseSide} />;
  if (dialog === 'rules') return <RulesDialog onClose={onCloseSide} />;
  if (ui.state === 'matchEnd') return <MatchEnd ui={ui} online={online} />;

  if (dialog === 'pause') {
    return (
      <Dialog
        title={t('paused')}
        text={showKeysHint ? t('pausedText') : undefined}
        onClose={onResume}
        actions={[
          { label: t('resume'), onClick: onResume, primary: true },
          settingsAction,
          rulesAction,
          { label: t('mainMenu'), onClick: onLeave },
        ]}
      />
    );
  }

  if (dialog === 'quit') {
    return (
      <Dialog
        title={t(local ? 'quitTitle' : 'leaveTitle')}
        text={t(
          local
            ? 'quitText'
            : online.room?.settings.leavers === 'out'
              ? 'leaveTextOut'
              : 'leaveText',
        )}
        onClose={onResume}
        actions={[
          { label: t('keepPlaying'), onClick: onResume, primary: true },
          ...(withSettings ? [settingsAction, rulesAction] : []),
          { label: t(local ? 'quitYes' : 'leaveYes'), onClick: onLeave },
        ]}
      />
    );
  }
  return null;
}
