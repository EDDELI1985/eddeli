const url = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
const siteOrigin = "https://eddeli1985.github.io";
const appKey = "sb_publishable_d3KzzBG8sXIz_p9YJ1jR4A_2x6xbKJb";
const aliasDomain = "@comunidad.eddeli1985.github.io";
const table = "/rest/v1/club_community_recovery_codes";
const headers = {
  "Access-Control-Allow-Origin": siteOrigin,
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "apikey, authorization, x-client-info, content-type",
  "Cache-Control": "no-store",
};

type CommunityUser = { id: string; email?: string; app_metadata?: { community_signup?: boolean } };
type RecoveryCode = { user_id: string; code_hash: string };

const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
const hash = async (value: string) =>
  hex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))));
const reply = (status: number, body: Record<string, string>) => Response.json(body, { status, headers });

function api(path: string, method: string, body?: unknown, prefer?: string) {
  return fetch(url + path, {
    method,
    headers: {
      apikey: serviceKey!,
      Authorization: "Bearer " + serviceKey,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  });
}

function eligible(user: CommunityUser, alias: string) {
  return user.app_metadata?.community_signup === true && user.email === alias;
}

async function issue(request: Request, alias: string) {
  const token = request.headers.get("Authorization");
  if (!token?.startsWith("Bearer ")) return reply(401, { code: "recovery_signin" });
  const result = await fetch(url + "/auth/v1/user", {
    headers: { apikey: appKey, Authorization: token },
    signal: AbortSignal.timeout(8000),
  });
  if (!result.ok) return reply(401, { code: "recovery_signin" });
  const user: CommunityUser = await result.json();
  if (!eligible(user, alias)) return reply(400, { code: "recovery_email" });
  const code = hex(crypto.getRandomValues(new Uint8Array(20)));
  const saved = await api(table + "?on_conflict=user_id", "POST", {
    user_id: user.id,
    code_hash: await hash(code),
  }, "resolution=merge-duplicates");
  if (!saved.ok) return reply(503, { code: "recovery_unavailable" });
  return reply(200, { recoveryCode: code.match(/.{5}/g)!.join("-") });
}

async function redeem(alias: string, code: string) {
  const invalid = () => reply(400, { code: "recovery_invalid" });
  const digest = await hash(code);
  const match = table + "?code_hash=eq." + digest;
  const lookup = await api(match, "GET");
  if (!lookup.ok) return reply(503, { code: "recovery_unavailable" });
  const [record]: RecoveryCode[] = await lookup.json();
  if (!record) return invalid();

  const auth = await api("/auth/v1/admin/users/" + record.user_id, "GET");
  if (auth.status === 404) return invalid();
  if (!auth.ok) return reply(503, { code: "recovery_unavailable" });
  const owner: CommunityUser = await auth.json();
  if (!eligible(owner, alias)) return invalid();

  const claimed = await api(match, "DELETE", undefined, "return=representation");
  if (!claimed.ok) return reply(503, { code: "recovery_unavailable" });
  const [used]: RecoveryCode[] = await claimed.json();
  if (!used) return invalid();
  try {
    const link = await api("/auth/v1/admin/generate_link", "POST", { type: "recovery", email: alias });
    if (link.ok) {
      const result = await link.json();
      if (typeof result.hashed_token === "string" && result.hashed_token) {
        return reply(200, { recoveryToken: result.hashed_token });
      }
    }
  } catch {
    // Restore the code if the Auth request failed before a token was returned.
  }
  await api(table + "?on_conflict=user_id", "POST", used, "resolution=ignore-duplicates");
  return reply(503, { code: "recovery_unavailable" });
}

Deno.serve(async (request: Request) => {
  if (request.headers.get("origin") !== siteOrigin) return reply(403, { code: "invalid_origin" });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return reply(405, { code: "invalid_method" });
  if (request.headers.get("apikey") !== appKey) return reply(403, { code: "invalid_app_key" });
  if (!url || !serviceKey) return reply(503, { code: "recovery_unavailable" });
  try {
    const body = await request.text();
    if (body.length > 2000) return reply(400, { code: "recovery_invalid" });
    const data = JSON.parse(body);
    const email = typeof data?.email === "string" ? data.email.trim().toLowerCase() : "";
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.endsWith(aliasDomain)) {
      return reply(400, { code: "recovery_email" });
    }
    const alias = await hash(email) + aliasDomain;
    if (data.action === "issue") return await issue(request, alias);
    if (data.action === "redeem" && typeof data.code === "string") {
      const code = data.code.toLowerCase().replace(/[-\s]/g, "");
      if (/^[0-9a-f]{40}$/.test(code)) return await redeem(alias, code);
    }
    return reply(400, { code: "recovery_invalid" });
  } catch {
    return reply(503, { code: "recovery_unavailable" });
  }
});
