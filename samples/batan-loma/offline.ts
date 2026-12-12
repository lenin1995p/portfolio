// ── Portal Batan Loma ──
// Cola sin conexión: lo registrado sin señal se guarda y se sube al volver internet.
// Offline queue: writes made without signal are stored and synced when back online.

// Datos sin internet: copia local de lotes/calles y cola de cambios pendientes.
import type { LL } from './routing';
import type { MapLot, MapRoad } from '../components/LotMap';
import type { Lugar } from './navegar';

export type Op =
  | { k: 'lot'; id: string; num: number; owner: string; status: string; pts: LL[]; err?: string }
  | { k: 'road'; id: string; name: string; rkind: string; pts: LL[]; err?: string }
  | { k: 'place'; id: string; name: string; pkind: string; lat: number; lng: number; err?: string }
  | { k: 'del'; t: 'lots' | 'roads' | 'places'; id: string; label: string; err?: string };

export const uid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));
export function cacheGet<T>(k: string): T | null { try { const s = localStorage.getItem(k); return s ? (JSON.parse(s) as T) : null; } catch { return null; } }
export function cacheSet(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
/** Corta una espera de red: con señal débil una petición puede quedarse colgada sin fallar. */
export function conTiempo<T>(p: PromiseLike<T>, ms = 9000): Promise<T> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) return Promise.reject(new Error('sin internet'));
  return Promise.race([Promise.resolve(p), new Promise<T>((_, rej) => setTimeout(() => rej(new Error('tiempo agotado')), ms))]);
}
export const readQueue = (): Op[] => cacheGet<Op[]>('bl:queue') ?? [];
export const writeQueue = (q: Op[]) => cacheSet('bl:queue', q);

/** Datos del servidor + cambios pendientes = lo que se ve en el mapa. */
export function applyQueue(base: { lots: MapLot[]; roads: MapRoad[]; places?: Lugar[] }, q: Op[]) {
  let lots = [...base.lots], roads = [...base.roads], places = [...(base.places ?? [])];
  for (const o of q) {
    if (o.k === 'lot' && !lots.some((l) => l.id === o.id)) lots.push({ id: o.id, num: o.num, status: o.status, owner: o.owner, pts: o.pts, pending: true });
    else if (o.k === 'road' && !roads.some((r) => r.id === o.id)) roads.push({ id: o.id, name: o.name, kind: o.rkind, pts: o.pts, pending: true });
    else if (o.k === 'place' && !places.some((p) => p.id === o.id)) places.push({ id: o.id, name: o.name, kind: o.pkind, lat: o.lat, lng: o.lng, pending: true });
    else if (o.k === 'del') { lots = lots.filter((l) => !(o.t === 'lots' && l.id === o.id)); roads = roads.filter((r) => !(o.t === 'roads' && r.id === o.id)); places = places.filter((p) => !(o.t === 'places' && p.id === o.id)); }
  }
  return { lots: lots.sort((a, b) => a.num - b.num), roads, places };
}

const isNet = (e: any) => !e.code && /fetch|network|load failed|offline/i.test(e.message || '');
/** Sube la cola. Idempotente: si se corta a la mitad, reintenta sin duplicar (ids creados en el teléfono). */
export async function syncQueue(sb: any) {
  const rest: Op[] = []; let done = 0, offline = false;
  for (const o of readQueue()) {
    if (offline) { rest.push(o); continue; }
    delete o.err;
    try {
      let err: any = null;
      if (o.k === 'lot') {
        err = (await sb.from('lots').upsert({ id: o.id, lot_number: o.num, owner_name: o.owner, status: o.status }, { onConflict: 'id' })).error;
        if (!err) err = (await sb.from('waypoints').upsert(o.pts.map((p, i) => ({ lot_id: o.id, point_order: i + 1, lat: p.lat, lng: p.lng })), { onConflict: 'lot_id,point_order' })).error;
      } else if (o.k === 'road') {
        err = (await sb.from('roads').upsert({ id: o.id, name: o.name, kind: o.rkind }, { onConflict: 'id' })).error;
        if (!err) err = (await sb.from('road_points').upsert(o.pts.map((p, i) => ({ road_id: o.id, point_order: i + 1, lat: p.lat, lng: p.lng })), { onConflict: 'road_id,point_order' })).error;
      } else if (o.k === 'place') {
        err = (await sb.from('places').upsert({ id: o.id, name: o.name, kind: o.pkind, lat: o.lat, lng: o.lng }, { onConflict: 'id' })).error;
      } else err = (await sb.from(o.t).delete().eq('id', o.id)).error;
      if (!err) done++;
      else if (isNet(err)) { offline = true; rest.push(o); }
      else { o.err = err.code === '23505' ? 'Ese número de lote ya existe en el servidor.' : err.code === '42501' ? 'No tiene permiso para el mapa (pídalo a un superadmin).' : err.message; rest.push(o); }
    } catch { offline = true; rest.push(o); }
  }
  writeQueue(rest);
  return { done, left: rest.length, offline, errors: rest.filter((o) => o.err).length };
}
