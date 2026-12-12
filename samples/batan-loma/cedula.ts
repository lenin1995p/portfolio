// Valida una cédula ecuatoriana: 10 dígitos, provincia 01–24 (o 30 para registros en el exterior),
// tercer dígito menor a 6 y dígito verificador (módulo 10).
export function cedulaValida(c: string) {
  if (!/^\d{10}$/.test(c)) return false;
  const prov = +c.slice(0, 2);
  if (!((prov >= 1 && prov <= 24) || prov === 30) || +c[2] >= 6) return false;
  let s = 0;
  for (let i = 0; i < 9; i++) { let d = +c[i] * (i % 2 === 0 ? 2 : 1); if (d > 9) d -= 9; s += d; }
  return (10 - (s % 10)) % 10 === +c[9];
}
/** "3, 10 y 12" -> [3, 10, 12] */
export const leerLotes = (t: string) => Array.from(new Set((t.match(/\d{1,4}/g) ?? []).map(Number))).sort((a, b) => a - b);
