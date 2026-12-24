let counter = 0;

/** Collision-resistant id without native crypto dependencies. */
export function makeId(prefix = 'id'): string {
  counter = (counter + 1) % 1_000_000;
  const time = Date.now().toString(36);
  const random = Math.floor(Math.random() * 0xffffffff)
    .toString(36)
    .padStart(7, '0');
  return `${prefix}_${time}${counter.toString(36)}${random}`;
}

export function trackKey(source: string, sourceId: string): string {
  return `${source}:${sourceId}`;
}

export function parseTrackKey(key: string): {source: string; sourceId: string} {
  const index = key.indexOf(':');
  if (index === -1) return {source: key, sourceId: key};
  return {source: key.slice(0, index), sourceId: key.slice(index + 1)};
}
