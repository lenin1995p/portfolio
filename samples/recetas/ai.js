// ── Sacha Llakta Recetas ──
// Extracto: modelo de IA intercambiable con respaldo + validación de JSON.
// Excerpt: swappable AI model with fallback + JSON validation of the answer.

// Llamadas a modelos de texto de Workers AI, con modelo de respaldo.
// Cloudflare retira modelos de vez en cuando (llama-3.1-8b se retiró el 30 de mayo de 2026).
// Si un modelo deja de existir, cambia AI_TEXT_MODEL en wrangler.toml sin tocar el código.

const DEFAULT_MODELS = [
  "@cf/google/gemma-4-26b-a4b-it",
  "@cf/meta/llama-4-scout-17b-16e-instruct",
];

export function textModels(env) {
  const list = [env.AI_TEXT_MODEL, env.AI_TEXT_MODEL_FALLBACK, ...DEFAULT_MODELS].filter(Boolean);
  return [...new Set(list)];
}

/** Saca el texto de la respuesta, venga en el formato que venga. */
export function extractText(out) {
  if (out == null) return "";
  if (typeof out === "string") return out;
  if (typeof out.response === "string" && out.response.trim()) return out.response;
  if (out.response && typeof out.response === "object") return JSON.stringify(out.response);
  const c = out.choices?.[0]?.message?.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) return c.map((p) => (typeof p === "string" ? p : p?.text || "")).join("");
  if (typeof out.result?.response === "string") return out.result.response;
  return "";
}

/** Encuentra el primer objeto JSON completo dentro de un texto. */
export function extractJson(text) {
  const s = String(text || "").replace(/```(?:json)?/gi, "");
  let start = s.indexOf("{");
  while (start !== -1) {
    let depth = 0, inStr = false, esc = false;
    for (let i = start; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === "{") depth++;
      else if (ch === "}" && --depth === 0) {
        try { return JSON.parse(s.slice(start, i + 1)); } catch { break; }
      }
    }
    start = s.indexOf("{", start + 1);
  }
  throw new Error("no_json_in_response");
}

/**
 * Pide una respuesta JSON. Prueba los modelos en orden hasta que uno responda
 * algo que pase `accept(json)`. Devuelve { json, model }.
 */
export async function chatJson(env, messages, { max_tokens = 1024, accept = () => true } = {}) {
  if (!env.AI) throw new Error("AI binding not configured");
  const errors = [];
  let partial = null;
  for (const model of textModels(env)) {
    try {
      const out = await env.AI.run(model, { messages, max_tokens, temperature: 0 });
      const json = extractJson(extractText(out));
      if (accept(json)) return { json, model };
      partial = partial || { json, model };
      errors.push(`${model}: respuesta incompleta`);
    } catch (e) {
      errors.push(`${model}: ${String(e?.message || e).slice(0, 160)}`);
    }
  }
  if (partial) return partial;
  throw new Error(errors.join(" | ").slice(0, 400));
}
