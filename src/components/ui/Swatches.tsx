// The twelve line colours as round buttons. `taken` colours cannot be picked.

import { PALETTE } from '../../../shared/config.ts';
import { useSettings } from '../../state/SettingsContext.tsx';
import { cssColor } from './cssColor.ts';

const NONE: ReadonlySet<number> = new Set();

interface Props {
  value: number;
  taken?: ReadonlySet<number>;
  onPick: (color: number) => void;
  className?: string;
}

export function Swatches({ value, taken = NONE, onPick, className = '' }: Props) {
  const { t, colorName } = useSettings();
  return (
    <div className={`swatches ${className}`} role="group" aria-label={t('pickColor')}>
      {PALETTE.map((c, i) => (
        <button
          key={c.hex}
          type="button"
          className="swatch"
          style={cssColor(c.hex)}
          aria-label={colorName(i)}
          aria-pressed={i === value}
          disabled={taken.has(i) && i !== value}
          onClick={() => onPick(i)}
        />
      ))}
    </div>
  );
}
