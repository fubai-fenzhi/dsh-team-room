/**
 * adapt.mjs —— 把 fetch Request 适配成 legacy-room 需要的 (req, res)
 * 只做形状转换，不碰业务逻辑。
 */
import { handle } from './legacy-room.mjs';

const PREFIX = '/team-room';

export function makeReqRes(request, bodyText = '') {
  const url = new URL(request.url);
  const path = url.pathname === PREFIX ? '/' : url.pathname.startsWith(PREFIX + '/')
    ? url.pathname.slice(PREFIX.length)
    : url.pathname;

  const headers = {};
  for (const [k, v] of request.headers.entries()) headers[k] = v;

  const req = {
    method: request.method,
    url: path + (url.search || ''),
    headers,
    async *[Symbol.asyncIterator]() {
      if (bodyText) yield Buffer.from(bodyText, 'utf8');
    },
  };

  const chunks = [];
  let status = 200;
  let resolveDone;
  const done = new Promise((resolve) => { resolveDone = resolve; });
  let ended = false;

  const resHeaders = {};
  const res = {
    get statusCode() { return status; },
    set statusCode(v) { status = v; },
    setHeader(k, v) { resHeaders[k] = v; },
    getHeader(k) { return resHeaders[k]; },
    writeHead(code, hdrs) {
      status = code;
      if (hdrs && typeof hdrs === 'object') Object.assign(resHeaders, hdrs);
      return res;
    },
    write(chunk) { if (chunk) chunks.push(Buffer.from(chunk)); return true; },
    end(chunk) {
      if (chunk) chunks.push(Buffer.from(chunk));
      if (!ended) { ended = true; resolveDone(); }
      return res;
    },
    get writableEnded() { return ended; },
  };

  return { req, res, done, chunks, headers: resHeaders, get status() { return status; } };
}

export async function handleFetch(request) {
  const method = String(request.method || 'GET').toUpperCase();
  const bodyText = method === 'GET' || method === 'HEAD' ? '' : await request.text();
  const ctx_ = makeReqRes(request, bodyText);
  await handle(ctx_.req, ctx_.res);
  await ctx_.done;
  const body = Buffer.concat(ctx_.chunks);
  return new Response(body, { status: ctx_.status, headers: ctx_.headers });
}

export { PREFIX };
