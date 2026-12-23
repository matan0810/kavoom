// The key a visitor's connections are counted under. One IPv6 household or phone holds a
// whole /64 block of addresses, so those count as one. Used by the rate limiter only; it is
// never logged or stored.
export function addressKey(ip: string | null): string {
  if (!ip) return '?';
  if (!ip.includes(':')) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const first = head ? head.split(':') : [];
  const last = tail ? tail.split(':') : [];
  const missing = tail === undefined ? 0 : Math.max(0, 8 - first.length - last.length);
  const groups = [...first, ...Array<string>(missing).fill('0'), ...last];
  return groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ''))
    .join(':');
}
