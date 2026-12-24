// The security headers, in one place: the build writes them into dist/_headers for the
// site's files (vite.config.ts), and the Worker adds them to its own answers.

function contentSecurityPolicy(host: string): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    // The site's own WebSocket by name: older Safari does not count it as 'self'.
    `connect-src 'self' wss://${host}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
    "frame-ancestors 'none'",
    // Trusted Types: script URLs and HTML can only come from our own policy (src/main.tsx).
    "require-trusted-types-for 'script'",
    'trusted-types kavoom',
  ].join('; ');
}

// host: the site's own host name (from "homepage" in package.json).
export function securityHeaders(host: string): Record<string, string> {
  return {
    'Content-Security-Policy': contentSecurityPolicy(host),
    'Strict-Transport-Security': 'max-age=31536000',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Cross-Origin-Resource-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  };
}

// The _headers file Cloudflare reads for static files. Files in assets/ carry a hash of
// their content in the name, so they never change; the rest is checked on every use.
export function headersFile(host: string): string {
  const lines = Object.entries(securityHeaders(host)).map(([name, value]) => `  ${name}: ${value}`);
  return [
    '/*',
    ...lines,
    '/assets/*',
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=31536000, immutable',
    '',
  ].join('\n');
}
