import type { CSSProperties } from 'react';

// The style that hands an element the colour its CSS rules read as var(--c).
export function cssColor(hex: string): CSSProperties {
  const style: CSSProperties & { '--c': string } = { '--c': hex };
  return style;
}
