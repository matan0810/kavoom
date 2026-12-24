// Outside data as a set of named values nothing is known about yet; anything that is not an
// object counts as empty.
export const fieldsOf = (v: unknown): Record<string, unknown> =>
  typeof v === 'object' && v !== null ? { ...v } : {};
