export const maxDuration = 60; // hold the request while Render wakes

const endpoint = process.env.NEXT_PUBLIC_MCP_URL || "http://127.0.0.1:8001/mcp";

async function proxy(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return new Response(null, { status: 403 });

  const headers = new Headers();
  for (const name of ["authorization", "accept", "content-type", "mcp-session-id", "mcp-protocol-version"]) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!headers.has("authorization")) return new Response(null, { status: 401 });

  try {
    const upstream = await fetch(endpoint, {
      method: request.method,
      headers,
      body: request.method === "POST" ? await request.text() : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(75_000)]),
    });
    const responseHeaders = new Headers({ "Cache-Control": "no-store" });
    for (const name of ["content-type", "mcp-session-id"]) {
      const value = upstream.headers.get(name);
      if (value) responseHeaders.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
  } catch {
    return new Response(null, { status: 502 });
  }
}

export { proxy as POST, proxy as DELETE };
