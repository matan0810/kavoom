// Match length, win by 2, bot level and power-ups. Used on the "one device" tab with
// the saved settings, and in an online room with the room's settings (host only).
//
// Each length shows the points it means for the players here right now; "Other"
// lets the players type their own number.

import { useEffect, useState } from 'react';
import {
  FIXED_LENGTHS,
  TARGET_LIMITS,
  clampTarget,
  matchTarget,
  type Length,
  type OnOff,
} from '../../../shared/config.ts';
import type { MatchChange, MatchChoices } from '../../../shared/protocol.ts';
import { useT } from '../../state/SettingsContext.tsx';
import { Segmented, type Option } from '../ui/Segmented.tsx';
import { SettingRow } from '../ui/SettingRow.tsx';

// The typed number. Kept as text while typing, so the field can be cleared and
// retyped; a valid number is passed on at once and the field is tidied on blur.
interface TargetProps {
  value: number;
  disabled: boolean;
  onChange: (target: number) => void;
}

function TargetField({ value, disabled, onChange }: TargetProps) {
  const t = useT();
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  return (
    <input
      className="field number"
      type="number"
      inputMode="numeric"
      min={TARGET_LIMITS.min}
      max={TARGET_LIMITS.max}
      aria-label={t('customTarget')}
      value={text}
      disabled={disabled}
      onChange={(e) => {
        setText(e.target.value);
        if (e.target.value !== '') onChange(clampTarget(e.target.value));
      }}
      onBlur={() => setText(String(value))}
    />
  );
}

interface Props {
  values: MatchChoices;
  players: number;
  onChange: (change: MatchChange) => void;
  disabled?: boolean;
}

export function MatchSettings({ values, players, onChange, disabled = false }: Props) {
  const t = useT();
  const onOff: Option<OnOff>[] = [
    ['on', t('on')],
    ['off', t('off')],
  ];
  const lengths: Option<Length>[] = [
    ...FIXED_LENGTHS.map((key) => [key, `${t(key)} · ${matchTarget(key, players)}`] as const),
    ['custom', t('custom')],
  ];
  const pickLength = (length: Length) => {
    // "Other" starts from the number that was showing, not from some old one.
    if (length === 'custom' && values.length !== 'custom') {
      onChange({ key: 'target', val: matchTarget(values.length, players, values.target) });
    }
    onChange({ key: 'length', val: length });
  };
  return (
    <>
      <SettingRow label={t('length')}>
        <Segmented
          className="lengths"
          label={t('length')}
          options={lengths}
          value={values.length}
          disabled={disabled}
          onChange={pickLength}
        />
      </SettingRow>
      {values.length === 'custom' && (
        <SettingRow label={t('customTarget')}>
          <TargetField
            value={values.target}
            disabled={disabled}
            onChange={(val) => onChange({ key: 'target', val })}
          />
        </SettingRow>
      )}
      <SettingRow label={t('winBy2')}>
        <Segmented
          label={t('winBy2')}
          options={onOff}
          value={values.winBy2}
          disabled={disabled}
          onChange={(val) => onChange({ key: 'winBy2', val })}
        />
      </SettingRow>
      <SettingRow label={t('botLevel')}>
        <Segmented
          label={t('botLevel')}
          options={[
            ['easy', t('easy')],
            ['medium', t('medium')],
            ['hard', t('hard')],
          ]}
          value={values.botLevel}
          disabled={disabled}
          onChange={(val) => onChange({ key: 'botLevel', val })}
        />
      </SettingRow>
      <SettingRow label={t('powerups')}>
        <Segmented
          label={t('powerups')}
          options={onOff}
          value={values.powerups}
          disabled={disabled}
          onChange={(val) => onChange({ key: 'powerups', val })}
        />
      </SettingRow>
    </>
  );
}
