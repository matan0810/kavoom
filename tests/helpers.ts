// Small things several tests need.

import assert from 'node:assert/strict';
import http from 'node:http';
import type { ServerMessage } from '../shared/protocol.ts';

// The value, for a place where a test knows it is there; fails the test when it is not.
export function must<T>(value: T | null | undefined): T {
  assert.ok(value !== null && value !== undefined, 'the test expected a value here');
  return value;
}

export type MessageOf<T extends ServerMessage['t']> = Extract<ServerMessage, { t: T }>;

// What one browser received from a room, ready to be looked through.
export class Inbox {
  readonly log: ServerMessage[] = [];

  readonly send = (text: string): void => {
    this.log.push(JSON.parse(text));
  };

  all<T extends ServerMessage['t']>(t: T): MessageOf<T>[] {
    return this.log.filter((m): m is MessageOf<T> => m.t === t);
  }

  // The newest message of a kind; fails the test when there is none.
  last<T extends ServerMessage['t']>(t: T): MessageOf<T> {
    return must(this.all(t).at(-1));
  }
}

// Puts stand-ins for browser features where the code looks for them.
export const setGlobals = (values: Record<string, unknown>): void => {
  for (const [name, value] of Object.entries(values))
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
};

interface Answer {
  status: number;
  headers: Record<string, string>;
  body: string;
}

// Asks a server on this machine. node:http sends the path exactly as written; fetch would
// tidy it first.
export function get(port: number, path: string, method = 'GET'): Promise<Answer> {
  return new Promise<Answer>((resolve, reject) => {
    const req = http.request({ host: 'localhost', port, path, method }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => {
        const headers = Object.entries(res.headers).map(([k, v]) => [k, String(v)]);
        resolve({ status: res.statusCode ?? 0, headers: Object.fromEntries(headers), body });
      });
    });
    req.on('error', reject);
    req.end();
  });
}
