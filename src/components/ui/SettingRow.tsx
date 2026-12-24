// One labelled setting: the name on one side, its control on the other.

import type { ReactNode } from 'react';

export function SettingRow({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="setting">
      <span className="setting-name">{label}</span>
      {children}
    </div>
  );
}
