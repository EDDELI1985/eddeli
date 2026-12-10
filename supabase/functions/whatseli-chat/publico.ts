import { answer, callGroq, origin, respond, scrubGroq } from "../_shared/eli-v25-engine.ts";

const sections = {
  citas: "Puedes pedir cita sin registrarte. Elige un servicio, un día y una hora en el formulario. Eli Beauty Studio confirma el turno.",
  tarjetas: "Cualquiera puede crear, descargar y compartir una ELI Gift Card sin cuenta. Elige un diseño, indica el nombre de quien recibe el regalo y un importe desde 1.500 CUP. El nombre del remitente y la dedicatoria son opcionales. Puedes compartirla por WhatsApp. El salón confirma el pago antes de cargar el saldo.",
  club: "Puedes explorar el Club ELI sin cuenta. La tarjeta personal, los sellos y los premios de cada socia requieren su acceso privado.",
  academia: "ELI Beauty Academy ofrece formación en belleza, incluido el curso de extensiones de pestañas. En EDDELI, abre Academia para ver la formación y los requisitos de acceso.",
  eddeli: "EDDELI reúne el Club ELI, las citas de Eli Beauty Studio, ELI Gift Card y ELI Beauty Academy."
};

const publicInstructions = [
  "Eres ELI, la asistente de EDDELI. Responde en el idioma de la pregunta y habla con claridad.",
  "Estás en modo público. Usa solamente los hechos públicos proporcionados. Puedes orientar y aclarar dudas, pero no inventes precios, horarios, políticas ni resultados.",
  "Careces de herramientas, reservas, historial privado, agenda y registros personales. Nunca afirmes que consultaste o cambiaste algo, ni pidas claves, códigos privados o datos personales.",
  "Si solicitan datos privados o una gestión, explica que este espacio sirve para orientación pública. Si falta información, dilo y ofrece una sección pública.",
  "Devuelve únicamente JSON con reply (hasta 650 caracteres, sin enlaces ni Markdown) y link (citas, tarjetas, club, academia, eddeli o null).",
  JSON.stringify(sections)
].join("\n");

type PublicInput = { message: string; previous?: string[] };

async function readInput(req: Request): Promise<PublicInput | null> {
  const reader = req.body?.getReader();
  if (!reader) return null;
  let size = 0;
  let text = "";
  const decoder = new TextDecoder();
  try {
    for (;;) {
      const {value, done} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > 6000) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      text += decoder.decode(value, {stream:true});
    }
    const input = JSON.parse(text + decoder.decode());
    if (typeof input?.message !== "string" || !input.message.trim() || input.message.length > 1000) return null;
    if (input.previous !== undefined && (!Array.isArray(input.previous) || input.previous.length > 2 ||
      input.previous.some((value: unknown) => typeof value !== "string" || value.length > 450))) return null;
    return {message:input.message.trim(), previous:input.previous};
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

const privateRequest = /\b(agenda (privada|de otra)|historial|contrasena de otra|datos privados|mi memoria|recuerdo privado|mis sellos|mis pagos|datos de otra)\b/;
const normalize = (text: string) => text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

function publicGuide(message: string, previous: string[]) {
  const combined = normalize([...previous, message].join(" "));
  const current = normalize(message);
  if (/\bgift|regal/.test(current) || (!/\bcita|reserv/.test(current) && /\bgift|regal/.test(combined))) return {reply:sections.tarjetas, link:"tarjetas"};
  if (/\b(citas?|reservar|reserva|turnos?)\b/.test(current)) return {reply:sections.citas, link:"citas"};
  const context = previous.reduce((state, text) => answer(text, state), {});
  const topic = answer(message, context).topic;
  const links: Record<string, keyof typeof sections> = {booking:"citas", price:"citas", services:"citas", club:"club", academy:"academia", app:"eddeli"};
  const link = links[topic];
  if (link) {
    return {reply: sections[link], link};
  }
  return {reply:"¡Hola! Soy ELI. Puedo ayudarte a pedir una cita, conocer ELI Gift Card, explorar el Club ELI o encontrar la Academia."};
}

export async function answerPublic(req: Request) {
  const requestOrigin = req.headers.get("origin");
  if ((requestOrigin && requestOrigin !== origin) || req.headers.has("authorization")) {
    return respond({error:"Acceso público no válido."},403);
  }
  const input = await readInput(req);
  if (!input) return respond({error:"Escribe una pregunta de hasta 1.000 caracteres."},400);
  const previous = input.previous || [];
  if (privateRequest.test(normalize(input.message))) {
    return respond({reply:"Aquí puedo orientarte sobre información pública de EDDELI. Los datos personales se consultan desde la cuenta correspondiente."});
  }
  const fallback = publicGuide(input.message, previous);
  const secret = Deno.env.get("WHATSELI_GROQ_API_KEY");
  const base = Deno.env.get("SUPABASE_URL");
  const legacy = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  let serviceKey = legacy;
  if (!serviceKey) {
    try { serviceKey = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}").default; } catch { /* use public guidance */ }
  }
  if (secret && base && serviceKey) {
    try {
      const headers = {apikey:serviceKey, "Content-Type":"application/json"};
      const quota = await fetch(base + "/rest/v1/rpc/eli_public_take_quota", {
        method:"POST", headers:legacy ? {...headers, Authorization:"Bearer " + serviceKey} : headers,
        body:"{}", signal:AbortSignal.timeout(2500)
      });
      if (quota.ok && await quota.json() === true) {
        const signal = AbortSignal.timeout(6500);
        const response = await callGroq({
          method:"POST", signal,
          headers:{Authorization:"Bearer " + secret, "Content-Type":"application/json"},
          body:JSON.stringify({
            model:"openai/gpt-oss-20b", reasoning_effort:"low", max_completion_tokens:480,
            response_format:{type:"json_object"},
            messages:[
              {role:"system", content:publicInstructions},
              {role:"user", content:JSON.stringify({preguntasAnteriores:previous.map(scrubGroq), pregunta:scrubGroq(input.message)})}
            ]
          })
        }, signal, {remaining:0});
        if (response.ok) {
          const content = (await response.json()).choices?.[0]?.message?.content;
          const result = JSON.parse(content ?? "{}");
          if (typeof result.reply === "string" && result.reply.trim()) {
            const link = fallback.link ?? (Object.hasOwn(sections, result.link) ? result.link : undefined);
            const groundedReply = link === "tarjetas" ? sections.tarjetas : result.reply.replace(/https?:\/\/\S+/gi, "").trim().slice(0,800);
            return respond({engine:"openai/gpt-oss-20b", reply:groundedReply, link});
          }
        }
      }
    } catch { /* public guidance remains available */ }
  }
  return respond(fallback);
}
