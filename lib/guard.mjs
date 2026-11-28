/**
 * guard.mjs —— 本机来源校验（替代 requestRejection）
 *
 * 规则（约定 §鉴权）：
 *   1. Host 先剥端口，再比 hostname ∈ {127.0.0.1, localhost, [::1]}
 *   2. Origin 存在时，它的 hostname 也必须 ∈ 白名单
 *   3. Origin 缺失时只看 Host
 *   4. Host 缺失时放行（裸 socket 客户端，例如 Lua 桥；浏览器与 curl 必带 Host，挡不住的那类攻击一定带）
 */
export const LOCAL_HOSTS = new Set(['127.0.0.1', 'localhost', '[::1]', '::1']);

/** 从 Host / Origin 里取出 hostname：剥端口、IPv6 保留方括号 */
export function hostnameOf(value) {
  if (!value) return null;
  let v = String(value).trim();
  // Origin 可能是完整 URL
  if (/^[a-z]+:\/\//i.test(v)) {
    try {
      v = new URL(v).host;
    } catch {
      return null;
    }
  }
  // IPv6: [::1]:3099 或 [::1]
  const v6 = v.match(/^\[([^\]]+)\](?::\d+)?$/);
  if (v6) return '[' + v6[1] + ']';
  // 普通 host:port
  const v4 = v.match(/^([^:]+)(?::\d+)?$/);
  if (v4) return v4[1].toLowerCase();
  return null;
}

export function isLocal(value) {
  const host = hostnameOf(value);
  return host !== null && LOCAL_HOSTS.has(host);
}

/**
 * 返回 403 Response 表示拒绝，null 表示放行。
 * 同时接受 fetch Request（headers.get）与 node http req（headers 对象）。
 */
export function localGuard(request) {
  const header = (name) => {
    const h = request && request.headers;
    if (!h) return undefined;
    if (typeof h.get === 'function') return h.get(name) ?? undefined;
    return h[name] ?? h[name.toLowerCase()];
  };

  const host = header('host');
  const origin = header('origin');

  if (host && !isLocal(host)) {
    return Response.json({ error: 'only local requests are allowed', reason: 'host=' + host }, { status: 403 });
  }
  if (origin && !isLocal(origin)) {
    return Response.json({ error: 'only local origins are allowed', reason: 'origin=' + origin }, { status: 403 });
  }
  return null;
}
