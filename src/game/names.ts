// Drops characters that could break the page (names end up inside HTML).
// The check for rude names is in nameCheck.ts, and runs when a name is saved.
export const NAME_MAX = 18;
export function cleanName(raw: string, max = NAME_MAX): string {
  return raw.replace(/[<>&"`\\]/g, '').replace(/\s+/g, ' ').slice(0, max);
}
