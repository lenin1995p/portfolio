// ── Sacha Llakta Viáticos (Firebase Cloud Functions) ──
// Extracto: lectura del TOTAL de un recibo a partir del OCR de Google Cloud Vision.
// Cascada de 5 pasos; el paso 2 reconstruye subtotal + impuesto (+ propina) = total
// para recibos donde etiquetas y montos quedan desalineados.
// Excerpt: receipt TOTAL extraction from Cloud Vision OCR (5-step cascade, arithmetic check).

// parseMoney(), BRANDS y BOILER se definen en otra parte del archivo / defined elsewhere

function extractReceiptData(fullText, geoLines) {
  // Preferimos las filas geométricas (etiqueta y monto juntos); el texto
  // plano queda de respaldo.
  const rawLines = (geoLines && geoLines.length ? geoLines : fullText.split("\n"))
    .map(l => l.trim()).filter(Boolean);

  const moneyRe = /\$?\s*(\d{1,3}(?:[.,]\d{3})*[.,]\d{2})(?!\d)/g;

  const totalKey = /(total\s*a\s*pagar|grand\s*total|amount\s*due|balance\s*due|total\s*due|importe\s*total|eat[\s-]?in\s*total|\btotal\b|monto\s*total)/i;
  const antiKey  = /(sub\s*-?\s*total|subtotal|total\s*items|total\s*savings|total\s*discount|total\s*tax|total\s*qty|total\s*art)/i;
  const subKey   = /(sub\s*-?\s*total|subtotal)/i;
  const taxKey   = /\b(tax|impuesto|iva|hst|gst|pst|vat)\b/i;
  const tipKey   = /\b(tip|gratuity|propina|service\s*charge)\b/i;
  // Líneas de efectivo/cambio: sus montos NO pueden ser el total (el cliente
  // paga con un billete mayor), pero sí sirven como sumandos.
  const CASHY    = /\b(cash|efectivo|change|cambio|tendered|entregado|vuelto)\b/i;
  // Bloque de propinas sugeridas: trae montos mayores que el total real.
  const TIPBLOCK = /(suggested\s*(additional\s*)?tip|tip\s*suggestions?|propina\s*sugerida)/i;

  // ── Paso 0: cortar el bloque de propinas sugeridas ──
  let lines = rawLines;
  const tipIdx = lines.findIndex(l => TIPBLOCK.test(l));
  if (tipIdx > 0) lines = lines.slice(0, tipIdx);

  const moneyIn = (line) => {
    const out = []; let m; moneyRe.lastIndex = 0;
    while ((m = moneyRe.exec(line)) !== null) {
      const v = parseMoney(m[1]);
      if (v !== null && v > 0 && v < 100000) out.push(v);
    }
    return out;
  };

  // Inventario de montos + frecuencia (excluyendo líneas de efectivo como candidatos)
  const all = [], freq = {};
  lines.forEach((line, i) => {
    const cashy = CASHY.test(line);
    moneyIn(line).forEach(v => {
      all.push({ v, i, cashy });
      if (!cashy) freq[v] = (freq[v] || 0) + 1;
    });
  });

  // Componentes para la aritmética
  const pick = (re, blockAnti) => {
    const vals = [];
    lines.forEach(line => {
      if (!re.test(line)) return;
      if (blockAnti && antiKey.test(line) && !subKey.test(line)) return;
      moneyIn(line).forEach(v => vals.push(v));
    });
    return vals;
  };
  const subs = pick(subKey), taxes = pick(taxKey), tips = pick(tipKey);

  // subtotal + impuesto (+ propina) = total. Dos vías: por etiquetas cuando
  // están junto a su monto, y por combinaciones cuando el recibo pone las
  // etiquetas en un bloque y los montos en otro (ahí no hay etiqueta que valga).
  function totalByArithmetic() {
    const cands = [];
    const present = (x) => all.some(a => Math.abs(a.v - x) < 0.005);

    // Vía A: usando las etiquetas encontradas
    for (const sb of subs) {
      const taxOpts = taxes.length ? taxes : [0];
      const tipOpts = tips.length ? [0, ...tips] : [0];
      for (const tx of taxOpts) for (const tp of tipOpts) {
        const sum = Math.round((sb + tx + tp) * 100) / 100;
        if (sum > sb && present(sum)) cands.push(sum);
      }
    }

    // Vía B: sin etiquetas — buscar 2 o 3 montos que sumen otro monto impreso.
    // Solo se aceptan candidatos donde el sumando mayor es claramente el
    // subtotal (los demás son fracciones pequeñas: impuesto y propina).
    if (!cands.length) {
      const vals = [...new Set(all.filter(a => !a.cashy).map(a => a.v))].sort((a, b) => b - a);
      for (let i = 0; i < vals.length; i++) {
        const target = vals[i];
        for (let j = i + 1; j < vals.length; j++) {
          const base = vals[j];
          if (base < target * 0.5) break;           // el subtotal es la mayor parte
          const rest = Math.round((target - base) * 100) / 100;
          if (rest <= 0) continue;
          // ¿el resto es un monto impreso? (impuesto solo)
          if (present(rest)) { cands.push(target); break; }
          // ¿o se parte en dos montos impresos? (impuesto + propina)
          let split = false;
          for (let k = j + 1; k < vals.length && !split; k++) {
            const r2 = Math.round((rest - vals[k]) * 100) / 100;
            if (r2 > 0 && present(r2)) split = true;
          }
          if (split) { cands.push(target); break; }
        }
      }
    }
    return cands.length ? Math.max(...cands) : null;
  }

  let amount = null, how = null;

  // ── Paso 1: etiqueta de total con su monto en la MISMA fila ──
  const sameLine = [];
  lines.forEach(line => {
    if (!totalKey.test(line) || antiKey.test(line)) return;
    if (CASHY.test(line)) return;
    moneyIn(line).forEach(v => sameLine.push(v));
  });
  if (sameLine.length) { amount = Math.max(...sameLine); how = "label-same-line"; }

  // ── Paso 2: aritmética ── (también corrige al paso 1 si éste se quedó corto)
  const arith = totalByArithmetic();
  if (arith !== null) {
    if (amount === null) { amount = arith; how = "arithmetic"; }
    else if (arith > amount + 0.005) { amount = arith; how = "arithmetic-override"; }
  }

  // ── Paso 3: etiqueta "Total" sola, monto en la fila vecina ──
  if (amount === null) {
    for (let i = 0; i < lines.length; i++) {
      if (!totalKey.test(lines[i]) || antiKey.test(lines[i])) continue;
      if (moneyIn(lines[i]).length) continue;
      for (const j of [i + 1, i - 1]) {
        if (j < 0 || j >= lines.length) continue;
        if (CASHY.test(lines[j])) continue;
        const vs = moneyIn(lines[j]);
        if (vs.length) { amount = Math.max(...vs); how = "label-neighbor-line"; break; }
      }
      if (amount !== null) break;
    }
  }

  // ── Paso 4: el valor que más se repite (Total, Pago, Tarjeta...) ──
  if (amount === null) {
    const vals = Object.values(freq);
    if (vals.length) {
      const maxFreq = Math.max(...vals);
      if (maxFreq >= 2) {
        const rep = Object.keys(freq).filter(k => freq[k] === maxFreq).map(Number);
        amount = Math.max(...rep); how = "most-repeated";
      }
    }
  }

  // ── Paso 5: el mayor que no sea de una línea de efectivo ──
  if (amount === null) {
    const ok = all.filter(a => !a.cashy);
    const pool = ok.length ? ok : all;
    if (pool.length) { amount = Math.max(...pool.map(a => a.v)); how = "largest"; }
  }

  // Fecha
  let date = null;
  const dateRe = /\b(\d{1,2}[\/\-.]\d{1,2}[\/\-.](?:\d{4}|\d{2}))\b|\b((?:ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic|jan|apr|aug|dec)[a-z]*\.?\s+\d{1,2},?\s+\d{4})\b/i;
  const dm = fullText.match(dateRe);
  if (dm) date = (dm[1] || dm[2] || "").trim();

  // Comercio: 1) marca conocida en todo el texto  2) heurística sin relleno
  let merchant = null;
  for (const [re, name] of BRANDS) { if (re.test(fullText)) { merchant = name; break; } }
  if (!merchant) {
    const head = (fullText.split("\n").map(l => l.trim()).filter(Boolean)).slice(0, 12);
    for (const line of head) {
      const letters = (line.match(/[A-Za-zÁÉÍÓÚÑáéíóúñ]/g) || []).length;
      if (letters < 3) continue;
      if (BOILER.test(line)) continue;
      if (/^\d/.test(line) && letters < 6) continue;
      merchant = line.replace(/\s{2,}/g, " ").slice(0, 48);
      break;
    }
  }
  return { amount, date, merchant, how };
}

