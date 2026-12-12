// ── Chasqui Tena ──
// Extracto: tarea programada (cron cada minuto) que detecta pedidos sin repartidor
// o sin confirmar a los 5 min y avisa a administradores, restaurante y repartidores.
// Excerpt: per-minute cron that escalates stuck orders after 5 minutes.

const MIN_SIN_REPARTIDOR = 5;
const ESTADOS_LIBRES = ["confirmado", "listo"];

async function cron(env, cuando) {
  const ahora = cuando || Date.now();
  const libres = await fsQuery(env, "pedidos", [["fecha", "EQUAL", hoyEC(ahora)], ["repartidorId", "EQUAL", ""], ["estado", "IN", ESTADOS_LIBRES]]);
  for (const p of libres) {
    const min = (ahora - Date.parse(p.tConfirmado || p.creado)) / 60000; // desde que el restaurante lo confirmó
    if (!(min >= MIN_SIN_REPARTIDOR)) continue;
    const av = (await fsGet(env, "/avisos/" + p.id)) || {};
    if (av.sinRep) continue;
    await fsPatch(env, "/avisos/" + p.id, { sinRep: true });
    const m = Math.round(min);
    await Promise.all([
      aRol(env, "admin", "admin", { t: "⚠️ Pedido sin repartidor hace " + m + " min", b: p.id + " · " + (p.restNombre || "") + " → " + (p.barrio || ""), u: urlDe("admin"), tag: "sinrep-" + p.id, ttl: 1800 }),
      aRepartidoresEnTurno(env, { t: "⏰ Pedido esperando repartidor", b: (p.restNombre || "") + " → " + (p.barrio || "") + " · ganas " + envioTxt(p), u: urlDe("rep"), tag: "disp-" + p.id, ttl: 900 })
    ]);
  }
  // Pedido que el restaurante no confirma en 5 minutos → otro aviso al restaurante y a los administradores
  // (para que llamen al restaurante: el cliente está esperando)
  const sinConfirmar = await fsQuery(env, "pedidos", [["fecha", "EQUAL", hoyEC(ahora)], ["estado", "EQUAL", "nuevo"]]);
  for (const p of sinConfirmar) {
    const min = (ahora - Date.parse(p.creado)) / 60000;
    if (!(min >= MIN_SIN_REPARTIDOR)) continue;
    const av = (await fsGet(env, "/avisos/" + p.id)) || {};
    if (av.sinConf) continue;
    await fsPatch(env, "/avisos/" + p.id, { sinConf: true });
    const m = Math.round(min);
    await Promise.all([
      aRol(env, "rest", p.restId, { t: "⏰ Pedido " + p.id + " sin confirmar", b: "El cliente espera hace " + m + " min. Confírmalo o recházalo.", u: urlDe("rest"), tag: "ped-" + p.id, ttl: 1800 }),
      aRol(env, "admin", "admin", { t: "⏰ " + (p.restNombre || "Un restaurante") + " no confirma un pedido", b: p.id + " · hace " + m + " min · llama al restaurante", u: urlDe("admin"), tag: "sinconf-" + p.id, ttl: 1800 })
    ]);
  }
  // Una vez al día, a las 8:00 de Ecuador: resumen de suscripciones a los administradores
  const d = new Date(ahora);
  if (d.getUTCHours() === 13) await resumenSuscripciones(env, ahora);
  // Una vez al día (4:00 de Ecuador): borrar suscripciones viejas de clientes
  if (d.getUTCHours() === 9 && d.getUTCMinutes() === 0) {
    const viejas = await fsQuery(env, "pushSubs", [["vence", "LESS_THAN", new Date(ahora).toISOString()]]);
    for (const s of viejas) await fsDelete(env, "/pushSubs/" + s.id);
  }
}

