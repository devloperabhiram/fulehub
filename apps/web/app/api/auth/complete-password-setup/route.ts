import { NextResponse } from 'next/server';
import { resolveApiUpstreamUrl } from '@/lib/api-upstream';

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: 'Valid JSON is required.' }, { status: 400 });
  }

  try {
    const upstream = await fetch(resolveApiUpstreamUrl('/api/auth/complete-password-setup'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      cache: 'no-store',
    });
    const payload = await upstream.json().catch(() => ({ ok: upstream.ok }));
    return NextResponse.json(payload, { status: upstream.status });
  } catch {
    return NextResponse.json({ message: 'Unable to reach FUELVERSE authentication backend.' }, { status: 502 });
  }
}
