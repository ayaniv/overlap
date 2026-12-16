// `?wall=true` (or `?wall=1`) marks a wall-mounted screen: a display nobody stands at, whatever
// its orientation or device. Only those two values switch it on, so a stray `?wall=false` can't.
const WALL_MODE_PARAM = 'wall';
const WALL_MODE_ON_VALUES = new Set(['true', '1']);

// plain function, not a hook — like isMobileOS, the page's own query string doesn't change
// mid-session (the app only ever rewrites the #c= hash, which keeps the query string)
export function isWallMode(search: string = window.location.search): boolean {
  const value = new URLSearchParams(search).get(WALL_MODE_PARAM);
  return value !== null && WALL_MODE_ON_VALUES.has(value);
}

// a share link is for someone at their own desk, not another wall screen, so it never carries
// the param on — whatever its value
export function withoutWallParam(href: string): string {
  const url = new URL(href);
  // deleting re-serializes the whole query (`%20` becomes `+`), so a link without the param
  // goes back exactly as it came
  if (!url.searchParams.has(WALL_MODE_PARAM)) return href;
  url.searchParams.delete(WALL_MODE_PARAM);
  return url.toString();
}
