import { cookies } from 'next/headers';
import { resolveApiUpstreamUrl } from '@/lib/api-upstream';

interface RouteContext {
  params: Promise<{ path: string[] }>;
}

async function proxy(request: Request, context: RouteContext) {
  const { path } = await context.params;
  const cookieStore = await cookies();
  const token = cookieStore.get('fv_session')?.value;
  if (!token) return Response.json({ message: 'Authentication is required.' }, { status: 401 });

  const incomingUrl = new URL(request.url);
  const targetUrl = resolveApiUpstreamUrl(`/api/${path.map(encodeURIComponent).join('/')}`, incomingUrl.search);
  const method = request.method.toUpperCase();
  const headers = new Headers({ Authorization: `Bearer ${token}` });
  const contentType = request.headers.get('content-type');
  if (contentType) headers.set('Content-Type', contentType);
  const body = ['GET', 'HEAD'].includes(method) ? undefined : await request.text();

  try {
    const upstream = await fetch(targetUrl, { method, headers, body, cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    const responseHeaders = new Headers();
    const upstreamContentType = upstream.headers.get('content-type');
    if (upstreamContentType) responseHeaders.set('Content-Type', upstreamContentType);
    responseHeaders.set('Cache-Control', 'no-store');
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return Response.json({ message: 'The FUELVERSE API could not be reached.' }, { status: 502 });
  }
}

export const GET = proxy;
export const POST = proxy;
export const PATCH = proxy;
export const PUT = proxy;
export const DELETE = proxy;
