// ── Sacha Llakta Recetas ──
// Extracto: filtros antispam por reglas + revisión de contenido con IA.
// Excerpt: rule-based anti-spam filters + AI content review.

 *  flags:  motivos para mandarla a REVISIÓN manual (no se publica sola)
 */
export function checkSubmission(r) {
  const errors = [];
  const flags = [];
  const all = [r.title, r.description, r.ingredients, r.steps, r.notes, r.author_name, r.author_country, r.category_other, r.cuisine_other].join("\n");
  const lower = all.toLowerCase();

  for (const [field, [min, max]] of Object.entries(LIMITS)) {
    if (field === "other") continue;
    const len = String(r[field] || "").length;
    if (len < min) errors.push(`too_short:${field}`);
    if (len > max) errors.push(`too_long:${field}`);
  }
  if (lines(r.ingredients).length < 2) errors.push("few_ingredients");
  if (lines(r.steps).length < 1) errors.push("no_steps");

  if (URL_RE.test(all)) errors.push("links_not_allowed");
  if (EMAIL_RE.test(all.replace(r.author_email || "", ""))) errors.push("emails_not_allowed");
  if (BLOCKLIST.some((w) => lower.includes(w))) errors.push("blocked_words");

  if (PHONE_RE.test(all)) flags.push("phone_like_number");
  if (REPEAT_RE.test(all)) flags.push("repeated_characters");
  const letters = all.replace(/[^A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g, "");
  const upper = letters.replace(/[^A-ZÁÉÍÓÚÜÑ]/g, "");
  if (letters.length > 40 && upper.length / letters.length > 0.6) flags.push("mostly_uppercase");
  const letterRatio = letters.length / Math.max(1, all.replace(/\s/g, "").length);
  if (letterRatio < 0.45) flags.push("few_letters");

  return { errors, flags };
}

export function validEmail(e) {
  return typeof e === "string" && e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
}

/** Opinión de la IA: ¿es una receta real y apropiada? */
export async function aiReview(env, r) {
  if (!env.AI) return { skipped: true };
  const prompt = `You are a strict moderator for a family cookbook website. Decide if the submission below is a GENUINE, coherent cooking recipe (real ingredients, steps that make sense together, edible result) and safe (no spam, ads, insults, hate, sexual content, dangerous or non-food instructions, or jokes pretending to be a recipe). The recipe may be written in Spanish or English.
Reply ONLY with JSON: {"real_recipe": true|false, "safe": true|false, "reason": "<max 20 words, in Spanish>"}

TITLE: ${r.title}
DESCRIPTION: ${r.description || "-"}
INGREDIENTS:
${r.ingredients}
STEPS:
${r.steps}
NOTES: ${r.notes || "-"}`;
  try {
    const { json, model } = await chatJson(env, [{ role: "user", content: prompt }], {
      max_tokens: 300,
      accept: (j) => typeof j?.real_recipe === "boolean" && typeof j?.safe === "boolean",
    });
    return { real_recipe: json.real_recipe === true, safe: json.safe === true, reason: String(json.reason || "").slice(0, 200), model };
  } catch (e) {
    return { error: String(e?.message || e).slice(0, 300) };
  }
}
