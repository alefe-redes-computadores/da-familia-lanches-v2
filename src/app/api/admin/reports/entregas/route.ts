import { NextRequest, NextResponse } from 'next/server';
import { adminAuth } from '@/lib/integration/server/adminAuth';
import { isAdminReader } from '@/lib/integration/server/adminReader';
import { hmlAccessHeaders } from '@/lib/integration/server/relay';
import { integrationSignature } from '@/lib/integration/server/signature';
import { readEntregasSummary } from '@/lib/entregasSummary';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'cache-control': 'private, no-store' } });

export async function GET(req: NextRequest) {
  const bearer = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim() || '';
  try {
    const claims = bearer ? await adminAuth.verifyIdToken(bearer, true) : null;
    if (!claims?.email || !(await isAdminReader(claims))) return reply({ ok: false, error: 'UNAUTHORIZED' }, 401);
  } catch { return reply({ ok: false, error: 'UNAUTHORIZED' }, 401); }
  const from = req.nextUrl.searchParams.get('from') || '', to = req.nextUrl.searchParams.get('to') || '';
  // "Tudo" é o histórico inteiro: vai como tal ao Entregas, nunca como um recorte dos últimos dias.
  const all = req.nextUrl.searchParams.get('all') === '1';
  if (!DAY.test(to) || (!all && (!DAY.test(from) || from > to))) return reply({ ok: false, error: 'INVALID_PERIOD' }, 400);
  const target = process.env.DFL_ENTREGAS_INTEGRATION_URL?.trim(), secret = process.env.DFL_INTEGRATION_SIGNING_SECRET?.trim();
  if (!target || !secret) return reply({ ok: false, error: 'NOT_CONFIGURED' }, 503);
  try {
    const url = new URL('/api/integration/reports/site-summary', target).toString();
    const body = JSON.stringify(all ? { all: true, to } : { from, to }), timestamp = new Date().toISOString(), access = hmlAccessHeaders(url);
    const response = await fetch(url, {
      method: 'POST',
      ...(access['x-vercel-protection-bypass'] ? { redirect: 'error' as const } : {}),
      headers: { ...access, 'content-type': 'application/json', 'x-dfl-timestamp': timestamp, 'x-dfl-signature': `sha256=${integrationSignature(body, timestamp, secret)}` },
      body, cache: 'no-store', signal: AbortSignal.timeout(12000),
    });
    const summary = response.ok ? readEntregasSummary(await response.json().catch(() => null)) : null;
    return summary ? reply({ ok: true, summary }) : reply({ ok: false, error: response.status === 404 ? 'NOT_AVAILABLE_YET'
      : response.status === 400 && all ? 'ALL_NOT_SUPPORTED' : response.status === 503 ? 'TOO_LARGE' : 'ENTREGAS_UNAVAILABLE' }, 502);
  } catch { return reply({ ok: false, error: 'ENTREGAS_UNAVAILABLE' }, 502); }
}
