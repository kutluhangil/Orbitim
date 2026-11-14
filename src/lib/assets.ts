/**
 * Resolves a public-directory path against Vite's configured `BASE_URL` so
 * static assets work identically at `/` and under a GitHub Pages subpath
 * such as `/Orbitim/`.
 */
export function assetUrl(path: string): string {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  const normalizedPath = path.startsWith('/') ? path.slice(1) : path;
  return `${normalizedBase}${normalizedPath}`;
}
