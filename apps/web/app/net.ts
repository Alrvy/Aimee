export async function api<T>(path: string, data?: unknown): Promise<T> {
  const r = await fetch("/api/v1/" + path, {
    cache: "no-store",
    method: data === undefined ? "GET" : "POST",
    headers:
      data === undefined
        ? {}
        : { "content-type": "application/json", "x-aimee-request": "1" },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
  const result = await r.json().catch(() => ({}));
  if (!r.ok)
    throw Object.assign(new Error(result.message || "Service indisponible"), {
      status: r.status,
    });
  return result;
}
