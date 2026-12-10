import { NextRequest } from "next/server";
export const dynamic = "force-dynamic";
type Context = { params: Promise<{ path: string[] }> };
async function proxy(req: NextRequest, { params }: Context) {
  const { path } = await params;
  if (path.some((s) => s === "." || s === ".." || s.includes("/")))
    return new Response(null, { status: 400 });
  const origin = process.env.API_ORIGIN || "http://127.0.0.1:3001";
  const url =
    origin +
    "/api/v1/" +
    path.map(encodeURIComponent).join("/") +
    req.nextUrl.search;
  const headers = new Headers();
  for (const k of [
    "cookie",
    "content-type",
    "x-aimee-request",
    "accept-language",
  ]) {
    const v = req.headers.get(k);
    if (v) headers.set(k, v);
  }
  const opts: RequestInit & { duplex?: "half" } = {
    method: req.method,
    headers,
    cache: "no-store",
    redirect: "manual",
  };
  if (req.body && req.method !== "GET") {
    opts.body = req.body;
    opts.duplex = "half";
  }
  try {
    const upstream = await fetch(url, opts);
    const out = new Headers();
    for (const k of [
      "cache-control",
      "content-type",
      "content-disposition",
      "x-content-type-options",
      "set-cookie",
    ]) {
      const v = upstream.headers.get(k);
      if (v) out.set(k, v);
    }
    return new Response(upstream.body, {
      status: upstream.status,
      headers: out,
    });
  } catch {
    return Response.json(
      { message: "Service temporairement indisponible" },
      { status: 502 },
    );
  }
}
export { proxy as GET, proxy as POST };
