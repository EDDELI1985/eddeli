const projectUrl = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const siteOrigin = "https://eddeli1985.github.io";
const appKey = "sb_publishable_d3KzzBG8sXIz_p9YJ1jR4A_2x6xbKJb";
const cors = {
  "Access-Control-Allow-Origin": siteOrigin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, authorization, x-client-info, content-type",
};
const encoder = new TextEncoder();
const encodeHex = (value: ArrayBuffer) =>
  Array.from(new Uint8Array(value), (byte) => byte.toString(16).padStart(2, "0")).join("");

function response(status: number, code: string) {
  return Response.json({ code }, { status, headers: { ...cors, "Cache-Control": "no-store" } });
}

async function hashIp(ip: string, key: string) {
  const hmac = await crypto.subtle.importKey("raw", encoder.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return encodeHex(await crypto.subtle.sign("HMAC", hmac, encoder.encode(ip)));
}

Deno.serve(async (request: Request) => {
  if (request.headers.get("origin") !== siteOrigin) return response(403, "invalid_origin");
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return response(405, "invalid_method");
  if (request.headers.get("apikey") !== appKey) return response(403, "invalid_app_key");
  if (!projectUrl || !serviceKey) return response(503, "not_configured");

  try {
    const raw = await request.text();
    if (raw.length > 2000) return response(400, "invalid_profile");
    const { givenName, familyName, email, password } = JSON.parse(raw);
    if ([givenName, familyName, email, password].some((value) => typeof value !== "string")) {
      return response(400, "invalid_profile");
    }
    const displayName = [givenName.trim(), familyName.trim()].join(" ");
    const address = email.trim().toLowerCase();
    if (!givenName.trim() || !familyName.trim() || displayName.length > 50 ||
        address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ||
        password.length < 8 || encoder.encode(password).length > 72) {
      return response(400, "invalid_profile");
    }

    const headers = {
      apikey: serviceKey,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
    };
    const ip = request.headers.get("cf-connecting-ip");
    const reservation = await fetch(projectUrl + "/rest/v1/rpc/club_community_reserve_signup", {
      method: "POST",
      headers,
      body: JSON.stringify({ p_client_hash: ip ? await hashIp(ip, serviceKey) : null }),
      signal: AbortSignal.timeout(8000),
    });
    if (!reservation.ok) return response(503, "signup_unavailable");
    if (await reservation.json() !== true) return response(429, "signup_limit");

    // The address is a community login identifier only. Never confirm the actual mailbox
    // or create new credentials for any existing Club, academy or staff identity.
    const digest = encodeHex(await crypto.subtle.digest("SHA-256", encoder.encode(address)));
    const alias = digest + "@comunidad.eddeli1985.github.io";
    const created = await fetch(projectUrl + "/auth/v1/admin/users", {
      method: "POST",
      headers,
      body: JSON.stringify({
        email: alias,
        password,
        email_confirm: true,
        app_metadata: { community_signup: true },
        user_metadata: { community_display_name: displayName },
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (created.ok) return response(201, "created");

    const issue = await created.json();
    if (["email_exists", "user_already_exists"].includes(issue.error_code ?? issue.code)) {
      return response(409, "account_exists");
    }
    if (issue.error_code === "weak_password") return response(400, "weak_password");
    return response(503, "signup_unavailable");
  } catch {
    return response(503, "signup_unavailable");
  }
});
