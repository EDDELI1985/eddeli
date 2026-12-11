Deno.serve(async (request) => {
  const reply = (data: unknown, status: number) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

  if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const signature = request.headers.get("x-eli-notice-signature");
  if (!signature || !/^[0-9a-f]{64}$/.test(signature)) return reply({ error: "Forbidden" }, 403);

  let id: string;
  let body: string;
  try {
    ({ id, body } = await request.json());
  } catch {
    return reply({ error: "Invalid notice" }, 400);
  }
  if (typeof id !== "string" || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id) ||
      typeof body !== "string" || body.length < 100 || body.length > 4096 || !/^[A-Za-z0-9+/=]+$/.test(body)) {
    return reply({ error: "Invalid notice" }, 400);
  }
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply({ error: "Unavailable" }, 503);

  try {
    const result = await fetch(url + "/rest/v1/rpc/eli_receive_club_reservation_notice", {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ p_id: id, p_body: body, p_signature: signature }),
      signal: AbortSignal.timeout(6000),
    });
    if (result.status === 401 || result.status === 403) return reply({ error: "Forbidden" }, 403);
    if (!result.ok || await result.json() !== true) return reply({ error: "Unavailable" }, 503);
    return reply({ ok: true }, 200);
  } catch {
    return reply({ error: "Unavailable" }, 503);
  }
});
