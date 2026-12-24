import type { NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const path = request.nextUrl.pathname.slice("/api/twiggy".length);
  if (!/^\/(?:addresses|orders(?:\/ORD[A-Z0-9]+(?:\/track)?)?)$/.test(path)) {
    return new Response(null, { status: 404 });
  }

  const apiUrl = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";
  try {
    const response = await fetch(apiUrl.replace(/\/$/, "") + path, {
      headers: { Authorization: request.headers.get("authorization") ?? "" },
      cache: "no-store",
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(10_000)]),
    });
    return new Response(response.body, {
      status: response.status,
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    });
  } catch {
    return Response.json({ error: { message: "Couldn’t reach Twiggy. Try again." } }, { status: 502 });
  }
}
