/** A demo pertence à URL, nunca à coleção real nem ao cache público. */
export const demoMode = new URLSearchParams(location.search).get('demo') === '1';

export function demoPath(path: string): string {
  if (!demoMode) return path;
  const url = new URL(path, location.origin);
  url.searchParams.set('demo', '1');
  return `${url.pathname}${url.search}${url.hash}`;
}
