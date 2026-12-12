// ── Portal Batan Loma · batanloma.sachallakta.com ──
// Grafo de calles dibujadas con GPS + ruta más corta (Dijkstra) hasta un lote, 100% en el teléfono, sin internet.
// Street graph built from GPS-drawn roads + shortest path (Dijkstra) to a lot, fully offline on the phone.

// Rutas por las calles y senderos que la comunidad registró. Sin servidor, sin llaves.
// (Cuando no hay calle cerca, lib/navegar.ts guía en línea recta con la brújula.)
export type LL = { lat: number; lng: number };
export type RoadGeo = { id: string; name: string; kind: string; pts: LL[] };
export type Step = { text: string; meters: number };
export type RouteResult =
  | { ok: true; path: LL[]; steps: Step[]; total: number; exit: LL }
  | { ok: false; reason: string };

const R = 6371000;
const rad = (d: number) => (d * Math.PI) / 180;
export function dist(a: LL, b: LL) {
  const dLat = rad(b.lat - a.lat), dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
export function dir(a: LL, b: LL) {
  const dLng = rad(b.lng - a.lng), y = Math.sin(dLng) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(dLng);
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  return ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'][Math.round(deg / 45) % 8];
}
export function centroid(p: LL[]): LL { return { lat: p.reduce((s, x) => s + x.lat, 0) / p.length, lng: p.reduce((s, x) => s + x.lng, 0) / p.length }; }
export function pointInPolygon(pt: LL, poly: LL[]) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j];
    if ((a.lng > pt.lng) !== (b.lng > pt.lng) && pt.lat < ((b.lat - a.lat) * (pt.lng - a.lng)) / (b.lng - a.lng) + a.lat) inside = !inside;
  }
  return inside;
}
export function areaM2(p: LL[]) {
  if (p.length < 3) return 0;
  const o = p[0], k = Math.cos(rad(o.lat));
  const xy = p.map((q) => [rad(q.lng - o.lng) * R * k, rad(q.lat - o.lat) * R]);
  let s = 0;
  for (let i = 0; i < xy.length; i++) { const [x1, y1] = xy[i], [x2, y2] = xy[(i + 1) % xy.length]; s += x1 * y2 - x2 * y1; }
  return Math.abs(s) / 2;
}

type Edge = { to: number; w: number; name: string };
type Seg = { a: number; b: number; name: string; road: string };

// Punto más cercano de P al segmento AB (en metros locales).
function project(p: LL, a: LL, b: LL) {
  const k = Math.cos(rad(p.lat)), m = (q: LL) => [rad(q.lng - p.lng) * R * k, rad(q.lat - p.lat) * R];
  const [ax, ay] = m(a), [bx, by] = m(b), dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, -(ax * dx + ay * dy) / l2));
  const q = { lat: a.lat + (b.lat - a.lat) * t, lng: a.lng + (b.lng - a.lng) * t };
  return { q, d: dist(p, q) };
}

export class RoadGraph {
  nodes: LL[] = [];
  adj: Edge[][] = [];
  segs: Seg[] = [];
  exitNode = -1; // inicio de la calle "principal": se marca DESDE la Vía al Ahuano
  constructor(roads: RoadGeo[], snap = 15) {
    const ends: { n: number; road: string }[] = [];
    for (const r of roads) {
      if (r.pts.length < 2) continue;
      let prev = -1;
      r.pts.forEach((p, i) => {
        const n = this.add(p);
        if (prev >= 0) { this.link(prev, n, r.name); this.segs.push({ a: prev, b: n, name: r.name, road: r.id }); }
        if (i === 0 || i === r.pts.length - 1) ends.push({ n, road: r.id });
        if (i === 0 && r.kind === 'principal' && this.exitNode < 0) this.exitNode = n;
        prev = n;
      });
    }
    // Empalmes: el extremo de una calle se pega a otra calle cercana (≤ snap metros).
    for (const e of ends) {
      const best = this.nearest(this.nodes[e.n], e.road);
      if (best && best.d <= snap) {
        const p = this.split(best.i, best.q);
        if (p !== e.n) this.link(e.n, p, 'empalme');
      }
    }
  }
  private add(p: LL) { this.nodes.push(p); this.adj.push([]); return this.nodes.length - 1; }
  private link(a: number, b: number, name: string) { const w = dist(this.nodes[a], this.nodes[b]); this.adj[a].push({ to: b, w, name }); this.adj[b].push({ to: a, w, name }); }
  private nearest(p: LL, excludeRoad?: string) {
    let best: { i: number; q: LL; d: number } | null = null;
    this.segs.forEach((s, i) => {
      if (s.road === excludeRoad) return;
      const r = project(p, this.nodes[s.a], this.nodes[s.b]);
      if (!best || r.d < best.d) best = { i, q: r.q, d: r.d };
    });
    return best as { i: number; q: LL; d: number } | null;
  }
  // Inserta un nodo sobre el segmento i (permanente).
  private split(i: number, q: LL) {
    const s = this.segs[i];
    if (dist(q, this.nodes[s.a]) < 2) return s.a;
    if (dist(q, this.nodes[s.b]) < 2) return s.b;
    const n = this.add(q);
    this.link(s.a, n, s.name); this.link(n, s.b, s.name);
    this.segs.splice(i, 1, { ...s, b: n }, { ...s, a: n });
    return n;
  }
  /** Ruta desde `from` hasta el lote (o hasta la salida si lot es null). */
  route(from: LL, lot: LL[] | null, maxStart = 80, label = 'el lote'): RouteResult {
    if (this.segs.length === 0) return { ok: false, reason: 'Todavía no hay calles dibujadas.' };
    const saved = this.adj.map((a) => a.length), nCount = this.nodes.length;
    try {
      const sp = this.nearest(from);
      if (!sp || sp.d > maxStart) return { ok: false, reason: `Estás a ${Math.round(sp?.d ?? 0)} m de la calle más cercana. Camina hacia la calle y vuelve a intentar.` };
      const S = this.attach(from, sp);
      let T = -1, exit = from, tail = 0, tailTo = from;
      if (lot) {
        let bestD = Infinity, bv = lot[0], bq = null as ReturnType<RoadGraph['nearest']>;
        for (const v of lot) { const q = this.nearest(v); if (q && q.d < bestD) { bestD = q.d; bv = v; bq = q; } }
        if (!bq) return { ok: false, reason: 'Sin calles.' };
        T = this.attach(bq.q, bq); tail = bestD; tailTo = bv; exit = bq.q;
        if (bestD > 150) return { ok: false, reason: `Ese lote está a ${Math.round(bestD)} m de la calle más cercana. Dibuja la calle que llega hasta él.` };
      } else {
        if (this.exitNode < 0) return { ok: false, reason: 'No hay calle “principal” marcada. Dibújala empezando desde la Vía al Ahuano.' };
        T = this.exitNode; exit = this.nodes[T];
      }
      const dd = new Array(this.nodes.length).fill(Infinity), prev = new Array(this.nodes.length).fill(-1), via = new Array(this.nodes.length).fill(''), done = new Array(this.nodes.length).fill(false);
      dd[S] = 0;
      for (;;) {
        let u = -1;
        for (let i = 0; i < dd.length; i++) if (!done[i] && dd[i] < Infinity && (u < 0 || dd[i] < dd[u])) u = i;
        if (u < 0 || u === T) break;
        done[u] = true;
        for (const e of this.adj[u]) if (dd[u] + e.w < dd[e.to]) { dd[e.to] = dd[u] + e.w; prev[e.to] = u; via[e.to] = e.name; }
      }
      if (dd[T] === Infinity) return { ok: false, reason: 'Las calles no están conectadas entre sí. Dibuja la calle de unión (o acerca sus extremos a menos de 15 m).' };
      const ids: number[] = []; for (let n = T; n >= 0; n = prev[n]) ids.unshift(n);
      const path = ids.map((i) => this.nodes[i]);
      const steps: Step[] = [];
      if (sp.d > 5) steps.push({ text: `Camina ${Math.round(sp.d)} m hacia el ${dir(from, this.nodes[S === ids[0] ? S : ids[0]])} hasta la calle`, meters: sp.d });
      for (let k = 1; k < ids.length; k++) {
        const nm = via[ids[k]] === 'empalme' ? 'empalme' : via[ids[k]], w = dist(this.nodes[ids[k - 1]], this.nodes[ids[k]]);
        const last = steps[steps.length - 1];
        if (last && last.text.startsWith('Sigue por ' + nm)) { last.meters += w; } else if (nm !== 'empalme') steps.push({ text: 'Sigue por ' + nm, meters: w });
        else if (last) last.meters += w;
      }
      steps.forEach((s) => { if (s.text.startsWith('Sigue por')) s.text = `${s.text} · ${Math.round(s.meters)} m`; });
      if (lot) steps.push({ text: `Sal de la calle y camina ${Math.round(tail)} m hacia el ${dir(exit, tailTo)} hasta ${label}`, meters: tail });
      return { ok: true, path: lot ? [...path, tailTo] : path, steps, total: dd[T] + sp.d + tail, exit };
    } finally {
      this.adj.forEach((a, i) => { if (i < saved.length) a.length = saved[i]; });
      this.adj.length = nCount; this.nodes.length = nCount;
    }
  }
  // Nodo temporal sobre el segmento (se borra al terminar route()).
  private attach(p: LL, sp: { i: number; q: LL; d: number }) {
    const s = this.segs[sp.i], n = this.add(sp.q);
    this.link(n, s.a, s.name); this.link(n, s.b, s.name);
    void p;
    return n;
  }
}
