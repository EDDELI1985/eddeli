Deno.serve(async (request) => {
  const reply = (data: unknown, status: number) =>
    Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

  if (request.method !== "POST") return reply({ error: "Method not allowed" }, 405);
  const bridgeKey = request.headers.get("x-eli-booking-report");
  if (!bridgeKey || !/^[0-9a-f]{64}$/.test(bridgeKey)) {
    return reply({ error: "Forbidden" }, 403);
  }

  let from: unknown;
  let to: unknown;
  let ownerDetails = false;
  try {
    const body = await request.json();
    from = body.p_from;
    to = body.p_to;
    ownerDetails = body.p_owner_details === true;
  } catch {
    return reply({ error: "Invalid report dates" }, 400);
  }
  if (typeof from !== "string" || typeof to !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) {
    return reply({ error: "Invalid report dates" }, 400);
  }

  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return reply({ error: "Report source unavailable" }, 503);

  try {
    const result = await fetch(url + "/rest/v1/rpc/eli_booking_report_source", {
      method: "POST",
      headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ p_from: from, p_to: to, p_bridge_key: bridgeKey, ...(ownerDetails ? { p_owner_details: true } : {}) }),
      signal: AbortSignal.timeout(3000),
    });
    if (result.status === 401 || result.status === 403) return reply({ error: "Forbidden" }, 403);
    if (!result.ok) return reply({ error: "Report source unavailable" }, 502);
    return reply(await result.json(), 200);
  } catch {
    return reply({ error: "Report source unavailable" }, 502);
  }
});
