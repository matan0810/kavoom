// The players ordered by score. Shown beside the arena, as a strip above it
// on small screens, and inside the match end dialog. me: the row to mark as yours, or -1.

import { useT } from '../../state/SettingsContext.jsx';

export function Scoreboard({ players, me = -1 }) {
  const t = useT();
  const order = [...players].sort((a, b) => b.score - a.score || a.index - b.index);
  return (
    <ol className="scores">
      {order.map((p) => (
        <li
          key={p.index}
          className={[p.out && 'out', p.gone && 'gone', p.index === me && 'me']
            .filter(Boolean)
            .join(' ')}
          style={{ '--c': p.color }}
          aria-current={p.index === me || undefined}
        >
          <span className="dot" />
          <span className="who">
            {p.name}
            {p.gone && <small> · {t('leftGame')}</small>}
          </span>
          <span className="pts">{p.score}</span>
        </li>
      ))}
    </ol>
  );
}
