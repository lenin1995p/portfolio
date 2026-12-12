// ── Sacha Llakta Recetas · recetas.sachallakta.com ──
// Extracto: traducción ES↔EN de recetas completas con un LLM (Cloudflare Workers AI).
// Excerpt: full-recipe ES↔EN translation with an LLM (Cloudflare Workers AI).
// Código completo privado · Full source is private (available on request).

// Traducción automática ES <-> EN con un modelo de lenguaje de Workers AI.
// Se manda la receta COMPLETA de una sola vez para que el modelo entienda el contexto
// (así "pumpkin bread" sale "pan de zapallo" y no una traducción palabra por palabra).
// Al español usa los nombres de Ecuador, con el nombre general entre paréntesis en los ingredientes.
import { chatJson } from "./ai.js";

const LANG = { es: "Spanish as spoken in Ecuador", en: "English (United States)" };

// Nombres de Ecuador → (nombre general), para que cualquier latino entienda.
const GLOSARIO = [
  ["strawberries", "frutillas (fresas)"],
  ["fresh corn / corn on the cob / sweet corn", "choclo (elote o maíz tierno)"],
  ["pork", "chancho (cerdo)"],
  ["peanuts", "maní (cacahuate)"],
  ["peas", "arvejas (guisantes)"],
  ["green beans", "vainitas (ejotes)"],
  ["green plantain", "verde (plátano verde)"],
  ["ripe plantain", "maduro (plátano maduro)"],
  ["banana", "guineo (banano)"],
  ["pumpkin / squash", "zapallo (calabaza)"],
  ["beans", "fréjol (frijoles)"],
  ["peach", "durazno (melocotón)"],
  ["popcorn", "canguil (palomitas de maíz)"],
  ["hominy", "mote (maíz pelado cocido)"],
  ["annatto", "achiote"],
  ["raw cane sugar", "panela"],
];

const toLines = (t) => String(t || "").split("\n").map((s) => s.trim()).filter(Boolean);

function systemPrompt(from, to) {
  const glosario = GLOSARIO.map(([en, es]) => `  ${en} = ${es}`).join("\n");
  const dialecto = to === "es"
    ? `- Write in the Spanish of Ecuador, using the names Ecuadorian home cooks use. When the Ecuadorian name of an ingredient is very different from the general Spanish name, write the general name in parentheses ONLY in the "ingredients" list, for example "2 tazas de frutillas (fresas)". In the title, description, steps and notes use only the Ecuadorian name, without parentheses (for example "Pan de zapallo", "Lava las frutillas").
- Ecuadorian names (English = Ecuador (general Spanish)):
${glosario}`
    : `- The recipe may use Spanish from Ecuador. Understand these Ecuadorian names correctly and translate them to the natural English term (Ecuadorian = English):
${GLOSARIO.map(([en, es]) => `  ${es.replace(/ \(.*\)$/, "")} = ${en.split(" / ")[0]}`).join("\n")}
  (never translate "verde" or "maduro" as just "green" or "ripe")`;
  return `You are a professional culinary translator for a bilingual family cookbook.
Translate the recipe from ${LANG[from]} to ${LANG[to]}.
Rules:
- Use the natural name a home cook would use, never a word-by-word translation (for example "pumpkin bread" = "pan de zapallo", "baking soda" = "bicarbonato de sodio").
${dialecto}
- Keep traditional dish names that have no real translation (for example encebollado, maito, chicha, fanesca, tamales, bolón) exactly as written.
- Do NOT convert units, change numbers or fractions, add, remove, merge or reorder anything.
- "ingredients" and "steps" are lists: return exactly the same number of items, in the same order, one translated item per original item.
- Empty fields stay empty.
- Reply with ONLY a JSON object with the keys "title", "description", "ingredients", "steps", "notes". No explanations.`;
}

/** Devuelve los campos traducidos, p. ej. { title_es, ingredients_es, ... } */
export async function translateRecipe(env, row) {
  const from = row.orig_lang === "en" ? "en" : "es";
  const to = from === "es" ? "en" : "es";
  const src = {
    title: String(row[`title_${from}`] || "").trim(),
    description: String(row[`description_${from}`] || "").trim(),
    ingredients: toLines(row[`ingredients_${from}`]),
    steps: toLines(row[`steps_${from}`]),
    notes: String(row[`notes_${from}`] || "").trim(),
  };
  const accept = (j) =>
    typeof j?.title === "string" && j.title.trim() &&
    Array.isArray(j.ingredients) && j.ingredients.length === src.ingredients.length &&
    Array.isArray(j.steps) && j.steps.length === src.steps.length;

  const { json } = await chatJson(env, [
    { role: "system", content: systemPrompt(from, to) },
    { role: "user", content: JSON.stringify(src) },
  ], { max_tokens: 4096, accept });

  const asText = (v) => (Array.isArray(v) ? v.map((x) => String(x ?? "").trim()).filter(Boolean).join("\n") : String(v ?? "").trim());
  const out = {
    [`title_${to}`]: asText(json.title),
    [`description_${to}`]: src.description ? asText(json.description) : "",
    [`ingredients_${to}`]: asText(json.ingredients),
    [`steps_${to}`]: asText(json.steps),
    [`notes_${to}`]: src.notes ? asText(json.notes) : "",
  };
  if (!out[`title_${to}`] || !out[`ingredients_${to}`] || !out[`steps_${to}`]) throw new Error("translation_incomplete");
  return out;
}
