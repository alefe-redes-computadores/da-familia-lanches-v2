import { NextRequest, NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  // R253: confidential tracking entry. No third-party scripts, frames, cache or referrer.
  const tracking = request.nextUrl.pathname === '/acompanhar' || request.nextUrl.pathname.startsWith('/acompanhar/');
  if (tracking && host !== 'admin.dafamilialanches.com.br') {
    const nonce = crypto.randomUUID().replaceAll('-', '');
    const csp = [
      "default-src 'none'",
      `script-src 'self' 'nonce-${nonce}'`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data:",
      "font-src 'self' data:",
      "connect-src 'self'",
      "base-uri 'none'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'none'",
    ].join('; ');
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('Content-Security-Policy', csp);
    const response = NextResponse.next({request:{headers}});
    response.headers.set('Content-Security-Policy', csp);
    response.headers.set('Cache-Control', 'no-store');
    // Marker is emitted only by the real, enabled canonical tracking page.
    if (host === 'dafamilialanches.com.br' && request.nextUrl.pathname === '/acompanhar' &&
        process.env.DFL_SITE_TRACKING_ENABLED === '1') {
      response.headers.set('x-dfl-tracking-public-ready', 'v1');
    }
    response.headers.set('Referrer-Policy', 'no-referrer');
    response.headers.set('X-Content-Type-Options', 'nosniff');
    response.headers.set('X-Frame-Options', 'DENY');
    response.headers.set('Permissions-Policy', 'geolocation=(), camera=(), microphone=()');
    return response;
  }
  const { pathname } = request.nextUrl;
  const isAdminPath = pathname === "/admin" || pathname.startsWith("/admin/");
  if (host !== "admin.dafamilialanches.com.br" && !isAdminPath) return NextResponse.next();
  let response: NextResponse;
  if (isAdminPath) {
    response = NextResponse.next();
  } else {
    const url = request.nextUrl.clone();
    url.pathname = pathname === "/" ? "/admin" : `/admin${pathname}`;
    response = NextResponse.rewrite(url);
  }
  // Mantém o painel operacional fora da indexação em todos os hosts.
  // Não substitui autenticação, autorização ou regras do banco.
  response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  return response;
}

// Só onde há o que fazer: acompanhamento, painel e o endereço administrativo. A vitrine pública não passa por aqui.
export const config = {
  matcher: [
    "/acompanhar/:path*",
    "/admin/:path*",
    { source: "/((?!api|_next/static|_next/image|favicon.ico|.*\\..*).*)", has: [{ type: "host", value: "admin.dafamilialanches.com.br" }] },
  ],
};
