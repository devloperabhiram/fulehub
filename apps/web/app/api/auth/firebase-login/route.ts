import { NextResponse } from 'next/server';
import { resolveApiUpstreamUrl } from '@/lib/api-upstream';

function sanitizeUpstreamMessage(status: number, message: string | string[] | undefined): string {
  const raw = Array.isArray(message) ? message.join(', ') : message;
  if (status === 503 && raw && !/internal server error/i.test(raw)) {
    return raw;
  }
  if (!raw || status >= 500 || /internal server error/i.test(raw)) {
    return 'Internal authentication error. Service is temporarily unavailable, please try again later.';
  }
  if (/firebase|firestore|rtdb/i.test(raw)) {
    return 'Authentication failed. Please verify your account and try again.';
  }
  return raw;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'A valid JSON body is required.' }, { status: 400 });
  }

  try {
    const upstream = await fetch(resolveApiUpstreamUrl('/api/auth/firebase-login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const text = await upstream.text();
    let payload: { accessToken?: string; user?: unknown; message?: string | string[] } = {};
    try {
      payload = text ? (JSON.parse(text) as typeof payload) : {};
    } catch {
      payload = {};
    }

    if (!upstream.ok || !payload.accessToken || !payload.user) {
      return NextResponse.json(
        { message: sanitizeUpstreamMessage(upstream.status, payload.message) },
        { status: upstream.ok ? 502 : upstream.status },
      );
    }

    const response = NextResponse.json({ user: payload.user });
    response.cookies.set('fv_session', payload.accessToken, {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true',
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 8,
    });
    return response;
  } catch {
    return NextResponse.json(
      { message: 'Authentication service is unavailable. Please try again shortly.' },
      { status: 502 },
    );
  }
}
