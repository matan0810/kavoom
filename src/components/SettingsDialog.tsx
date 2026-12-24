// Sound and display settings. Opened from the menu and from inside a game.

import type { OnOff } from '../../shared/config.ts';
import { sfx } from '../engine/index.ts';
import { useSettings } from '../state/SettingsContext.tsx';
import type { Settings } from '../state/settings.ts';
import { Dialog } from './ui/Dialog.tsx';
import { Segmented, type Option } from './ui/Segmented.tsx';
import { SettingRow } from './ui/SettingRow.tsx';

function toggleFullscreen(): void {
  try {
    if (document.fullscreenElement) void document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  } catch {
    /* optional */
  }
}

export function SettingsDialog({ onClose }: { onClose: () => void }) {
  const { settings, update, t } = useSettings();
  const onOff: Option<OnOff>[] = [
    ['on', t('on')],
    ['off', t('off')],
  ];
  const set =
    <K extends 'sound' | 'shake' | 'pads'>(key: K) =>
    (val: Settings[K]) =>
      update((s) => {
        s[key] = val;
      });

  return (
    <Dialog
      title={t('moreSettings')}
      onClose={onClose}
      actions={[{ label: t('close'), onClick: onClose, primary: true }]}
    >
      <div className="dialog-rows">
        <SettingRow label={t('sound')}>
          <Segmented
            label={t('sound')}
            options={onOff}
            value={settings.sound}
            onChange={set('sound')}
          />
        </SettingRow>
        <SettingRow label={t('volume')}>
          <input
            type="range"
            min="0"
            max="100"
            aria-label={t('volume')}
            value={Math.round(settings.volume * 100)}
            onChange={(e) => {
              const volume = Number(e.target.value) / 100;
              sfx.volume = volume;
              update((s) => {
                s.volume = volume;
              });
            }}
            onPointerUp={() => sfx.pickup()}
            onKeyUp={() => sfx.pickup()}
          />
        </SettingRow>
        <SettingRow label={t('shake')}>
          <Segmented
            label={t('shake')}
            options={onOff}
            value={settings.shake}
            onChange={set('shake')}
          />
        </SettingRow>
        <SettingRow label={t('pads')}>
          <Segmented
            label={t('pads')}
            options={[['auto', t('auto')], ...onOff]}
            value={settings.pads}
            onChange={set('pads')}
          />
        </SettingRow>
        {document.fullscreenEnabled && (
          <button type="button" className="btn" onClick={toggleFullscreen}>
            {t('fullscreen')}
          </button>
        )}
      </div>
    </Dialog>
  );
}
