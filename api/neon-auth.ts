export const config = {
  runtime: 'edge',
};

const NEON_AUTH_BASE =
  process.env.NEON_AUTH_BASE_URL ||
  process.env.VITE_NEON_AUTH_URL ||
  'https://ep-shiny-shadow-brzdmhgn.neonauth.c-6.ap-southeast-1.aws.neon.tech/neondb/auth';

const FORWARD_REQUEST_HEADERS = [
  'accept',
  'authorization',
  'content-type',
  'cookie',
  'origin',
  'referer',
  'user-agent',
  'x-neon-client-info',
  'x-requested-with',
];

export default async function handler(req: Request): Promise<Response> {
  const incomingUrl = new URL(req.url);
  const authPath = incomingUrl.searchParams.get('__auth_path');
  incomingUrl.searchParams.delete('__auth_path');

  const subPath =
    authPath !== null
      ? authPath.replace(/^\/+/, '')
      : incomingUrl.pathname.replace(/^\/api\/neon-auth\/?/, '');
  const base = NEON_AUTH_BASE.replace(/\/+$/, '');
  const targetUrl = `${base}${subPath ? `/${subPath}` : ''}${incomingUrl.search}`;

  const upstreamHeaders = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = req.headers.get(name);
    if (value) {
      upstreamHeaders.set(name, value);
    }
  }
  if (!upstreamHeaders.has('origin')) {
    upstreamHeaders.set('origin', incomingUrl.origin);
  }

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const upstreamResponse = await fetch(targetUrl, {
    method: req.method,
    headers: upstreamHeaders,
    body: hasBody ? req.body : undefined,
    redirect: 'manual',
  });

  const responseHeaders = new Headers();
  const passThroughHeaders = [
    'content-type',
    'cache-control',
    'pragma',
    'location',
    'vary',
    'x-neon-ret-request-id',
    'x-trace-id',
  ];
  for (const name of passThroughHeaders) {
    const value = upstreamResponse.headers.get(name);
    if (value) {
      responseHeaders.set(name, value);
    }
  }

  const setCookies =
    typeof (upstreamResponse.headers as Headers & { getSetCookie?: () => string[] })
      .getSetCookie === 'function'
      ? (upstreamResponse.headers as Headers & { getSetCookie: () => string[] }).getSetCookie()
      : [];

  if (setCookies.length > 0) {
    for (const cookie of setCookies) {
      responseHeaders.append('set-cookie', cookie.replace(/;\s*Domain=[^;]*/i, ''));
    }
  } else {
    const singleCookie = upstreamResponse.headers.get('set-cookie');
    if (singleCookie) {
      responseHeaders.set('set-cookie', singleCookie.replace(/;\s*Domain=[^;]*/i, ''));
    }
  }

  return new Response(upstreamResponse.body, {
    status: upstreamResponse.status,
    statusText: upstreamResponse.statusText,
    headers: responseHeaders,
  });
}
