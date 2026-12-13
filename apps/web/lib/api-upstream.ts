export function resolveApiUpstreamUrl(path: string, search = ''): string {
  const baseUrl = process.env.API_INTERNAL_URL?.trim() || 'http://localhost:4000';
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const target = new URL(normalizedPath, baseUrl);
  if (search) {
    target.search = search;
  }
  return target.toString();
}
