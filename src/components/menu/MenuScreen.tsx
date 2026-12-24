// The menu: demo strip, top bar, and one of the two tabs.

import type { Identity } from '../../engine/net.ts';
import type { OnlineRoom } from '../../hooks/useOnlineRoom.ts';
import { useSettings } from '../../state/SettingsContext.tsx';
import type { Stats } from '../../state/stats.ts';
import { Hero } from './Hero.tsx';
import { TopBar } from './TopBar.tsx';
import { UpdateNotice } from './UpdateNotice.tsx';
import { LocalPane } from './LocalPane.tsx';
import { OnlinePane } from './OnlinePane.tsx';

interface Props {
  online: OnlineRoom;
  identity: Identity;
  stats: Stats;
  onStartLocal: () => void;
  onOpenSettings: () => void;
  onOpenRules: () => void;
}

export function MenuScreen({
  online,
  identity,
  stats,
  onStartLocal,
  onOpenSettings,
  onOpenRules,
}: Props) {
  const { settings, t } = useSettings();
  return (
    <main className="screen menu">
      <Hero />
      <TopBar onOpenSettings={onOpenSettings} onOpenRules={onOpenRules} />
      <UpdateNotice />
      {settings.tab === 'local' ? (
        <LocalPane onStart={onStartLocal} />
      ) : (
        <OnlinePane online={online} identity={identity} />
      )}
      {stats.matches > 0 && (
        <p className="hint record">{t('record', stats.wins, stats.matches, stats.best)}</p>
      )}
    </main>
  );
}
