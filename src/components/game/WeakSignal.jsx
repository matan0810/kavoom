// The small "weak connection" sign of an online match: signal bars, mostly empty. Beside
// the round number on a wide screen, on the corner of the menu button on a small one.

import { useT } from '../../state/SettingsContext.jsx';

export function WeakSignal() {
  const t = useT();
  return (
    <span
      className="weak-signal"
      role="status"
      aria-label={t('weakSignal')}
      title={t('weakSignal')}
    >
      <svg viewBox="0 0 18 14" width="18" height="14" aria-hidden="true">
        <rect x="1" y="9" width="4" height="5" rx="1" />
        <rect x="7" y="5" width="4" height="9" rx="1" opacity="0.3" />
        <rect x="13" y="1" width="4" height="13" rx="1" opacity="0.3" />
      </svg>
    </span>
  );
}
