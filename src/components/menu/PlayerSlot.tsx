// One of the six player rows on the "one device" tab:
// colour, name, off / player / bot, and the two steering keys for a human.

import { paletteColor } from '../../../shared/config.ts';
import { keyLabel } from '../../engine/input.ts';
import { useSettings } from '../../state/SettingsContext.tsx';
import type { PlayerSettings, Settings } from '../../state/settings.ts';
import { cssColor } from '../ui/cssColor.ts';
import { Segmented } from '../ui/Segmented.tsx';
import { Swatches } from '../ui/Swatches.tsx';

export type KeySide = 0 | 1; // left, right
const KEY_SIDES = [
  [0, 'left'],
  [1, 'right'],
] as const;

interface Props {
  index: number;
  pickerOpen: boolean;
  onTogglePicker: () => void;
  listening: KeySide | null; // the key cap waiting for a key press
  onListen: (side: KeySide) => void;
}

export function PlayerSlot({ index, pickerOpen, onTogglePicker, listening, onListen }: Props) {
  const { settings, update, t, colorName } = useSettings();
  const p = settings.players[index];
  if (!p) return null;
  const change = (fn: (me: PlayerSettings, s: Settings) => void) =>
    update((s) => {
      const me = s.players[index];
      if (me) fn(me, s);
    });

  const pickColor = (color: number) => {
    change((me, s) => {
      // A colour that another slot holds is swapped with this one.
      const other = s.players.find((q) => q !== me && q.color === color);
      if (other) other.color = me.color;
      me.color = color;
    });
    onTogglePicker();
  };

  return (
    <li
      className={`slot${p.mode === 'off' ? ' off' : ''}`}
      style={cssColor(paletteColor(p.color).hex)}
    >
      <button
        type="button"
        className="dot"
        aria-label={`${t('pickColor')}: ${colorName(p.color)}`}
        aria-expanded={pickerOpen}
        onClick={onTogglePicker}
      />
      <input
        className="slot-name"
        maxLength={10}
        value={p.name}
        placeholder={colorName(p.color)}
        aria-label={t('playerName', index + 1)}
        onChange={(e) =>
          change((me) => {
            me.name = e.target.value;
          })
        }
      />
      <Segmented
        label={t('playerName', index + 1)}
        options={[
          ['off', t('modeOff')],
          ['human', t('modeHuman')],
          ['bot', t('modeBot')],
        ]}
        value={p.mode}
        onChange={(mode) =>
          change((me) => {
            me.mode = mode;
          })
        }
      />
      {p.mode === 'human' && (
        <div className="slot-keys">
          {KEY_SIDES.map(([side, label]) => (
            <span key={side} className="slot-key">
              {t(label)}
              <button
                type="button"
                className={`keycap${listening === side ? ' listening' : ''}`}
                onClick={() => onListen(side)}
              >
                {listening === side ? t('pressKey') : keyLabel(p.keys[side], t)}
              </button>
            </span>
          ))}
        </div>
      )}
      {pickerOpen && <Swatches className="slot-pick" value={p.color} onPick={pickColor} />}
    </li>
  );
}
