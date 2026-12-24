// Runs the real Worker (worker/wrangler.jsonc) in Cloudflare's own runtime on this machine,
// for the tests. Needs dist/ to be built.

import { fileURLToPath } from 'node:url';

process.env.WRANGLER_SEND_METRICS = 'false';

export async function startWorker() {
  const { unstable_startWorker } = await import('wrangler');
  const worker = await unstable_startWorker({
    config: fileURLToPath(new URL('../worker/wrangler.jsonc', import.meta.url)),
    dev: { server: { port: 0 }, inspector: false, logLevel: 'error', persist: false },
  });
  await worker.ready;
  const url = await worker.url;
  return { origin: url.origin, port: Number(url.port), close: () => worker.dispose() };
}
