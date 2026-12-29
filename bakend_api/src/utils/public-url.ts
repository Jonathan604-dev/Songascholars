/**
 * Public address of this API, used in links to pictures and files.
 * Render gives its own address in RENDER_EXTERNAL_URL, so links also work there
 * when BACKEND_PUBLIC_URL was not set.
 */
export function backendPublicUrl(): string {
  return (
    process.env.BACKEND_PUBLIC_URL?.trim() ||
    process.env.RENDER_EXTERNAL_URL?.trim() ||
    `http://localhost:${process.env.PORT || 4000}`
  ).replace(/\/+$/, "");
}

/**
 * How many proxies stand in front of the API. The visitor's own address is behind them;
 * with a number that is too low, all visitors count as one and share the request limits.
 */
export function trustedProxyHops(): number {
  const configured = Number(process.env.TRUST_PROXY_HOPS);
  if (Number.isInteger(configured) && configured > 0) return configured;
  return process.env.RENDER ? 3 : 1;
}
