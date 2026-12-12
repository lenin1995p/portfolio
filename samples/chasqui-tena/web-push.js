// ── Chasqui Tena (delivery PWA) · sachallakta.com/pedidos ──
// Extracto: notificaciones Web Push cifradas a mano (RFC 8291 aes128gcm + VAPID/ES256)
// con Web Crypto, dentro de un Cloudflare Worker, sin librerías ni servidor propio.
// Excerpt: hand-written encrypted Web Push (RFC 8291 + VAPID) on a Cloudflare Worker.

const enc = new TextEncoder();
function b64u(buf) {
  const b = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = ""; for (let i = 0; i < b.length; i++) s += String.fromCharCode(b[i]);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function deB64u(str) {
  const s = String(str).replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(s + "===".slice((s.length + 3) % 4));
  const out = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
function unir() {
  const partes = Array.prototype.map.call(arguments, (x) => x instanceof Uint8Array ? x : new Uint8Array(x));
  const out = new Uint8Array(partes.reduce((s, p) => s + p.length, 0));
  let o = 0; partes.forEach((p) => { out.set(p, o); o += p.length; });
  return out;
}
async function hkdf(salt, ikm, info, largo) {
  const k = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt: salt, info: info }, k, largo * 8));
}
async function cifrar(p256dh, authB64, datos) {
  const uaPub = deB64u(p256dh), auth = deB64u(authB64);
  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
  const asPub = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPub, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const secreto = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const ikm = await hkdf(auth, secreto, unir(enc.encode("WebPush: info\u0000"), uaPub, asPub), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode("Content-Encoding: aes128gcm\u0000"), 16);
  const nonce = await hkdf(salt, ikm, enc.encode("Content-Encoding: nonce\u0000"), 12);
  const clave = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  const cifrado = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, clave, unir(datos, new Uint8Array([2]))));
  const cab = new Uint8Array(16 + 4 + 1 + asPub.length);
  cab.set(salt, 0); new DataView(cab.buffer).setUint32(16, 4096); cab[20] = asPub.length; cab.set(asPub, 21);
  return unir(cab, cifrado);
}
let vapidCache = null;
async function vapid(env) {
  if (vapidCache) return vapidCache;
  if (!env.VAPID_PRIVADA) throw new Error("Falta el secreto VAPID_PRIVADA");
  const j = JSON.parse(env.VAPID_PRIVADA);
  const clave = await crypto.subtle.importKey("jwk", { kty: "EC", crv: "P-256", d: j.d, x: j.x, y: j.y, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  vapidCache = { clave: clave, publica: b64u(unir(new Uint8Array([4]), deB64u(j.x), deB64u(j.y))) };
  return vapidCache;
}
async function cabeceraVapid(env, endpoint) {
  const v = await vapid(env);
  const h = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const c = b64u(enc.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: env.VAPID_SUBJECT || "mailto:admin@sachallakta.com" })));
  const firma = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, v.clave, enc.encode(h + "." + c));
  return "vapid t=" + h + "." + c + "." + b64u(firma) + ", k=" + v.publica;
}
async function enviarPush(env, sub, msg) {
  try {
    const datos = enc.encode(JSON.stringify({ t: msg.t, b: msg.b, u: msg.u, tag: msg.tag }));
    const cuerpo = await cifrar(sub.p256dh, sub.auth, datos);
    const r = await fetch(sub.endpoint, {
      method: "POST",
      headers: {
        "Authorization": await cabeceraVapid(env, sub.endpoint),
        "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
        "TTL": String(msg.ttl || 3600), "Urgency": "high"
      },
      body: cuerpo
    });
    // 404/410: el teléfono ya no existe o desactivó las notificaciones → se borra
    if ((r.status === 404 || r.status === 410) && sub.id) await fsDelete(env, "/pushSubs/" + sub.id).catch(() => {});
    if (!r.ok && r.status !== 404 && r.status !== 410) console.log("push", r.status, (await r.text().catch(() => "")).slice(0, 200));
    return { ok: r.ok, status: r.status };
  } catch (e) {
    console.log("push error", e && e.message);
    return { ok: false, status: 0 };
  }
}

