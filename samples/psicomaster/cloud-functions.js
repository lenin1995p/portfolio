// ── PSICOMASTER · Firebase Cloud Functions ──
// Extracto: (1) creación de la sala de video Daily.co desde el servidor, sin exponer la clave;
// (2) tarea cada hora que libera reservas virtuales no pagadas con reglas conservadoras.
// Excerpt: server-side Daily.co room creation + hourly job releasing unpaid virtual bookings.
// Constantes, plantillas de correo y crearSalaDaily() se definen en otra parte / defined elsewhere.

exports.crearSala = onCall(
  { secrets: [DAILY_API_KEY], region: "us-central1" },
  async (peticion) => {
    if (!peticion.auth) throw new HttpsError("unauthenticated", "Necesitas iniciar sesión.");

    const citaId = peticion.data && peticion.data.citaId;
    if (!citaId) throw new HttpsError("invalid-argument", "Falta el identificador de la cita.");

    const ref = db.collection("citas").doc(citaId);
    const snap = await ref.get();
    if (!snap.exists) throw new HttpsError("not-found", "Esa cita no existe.");

    const cita = snap.data();
    if (cita.sala) return { sala: cita.sala };

    try {
      const sala = await crearSalaDaily(cita);
      await ref.update({ sala });
      return { sala };
    } catch (e) {
      console.error(e);
      throw new HttpsError("internal", "No se pudo crear la sala.");
    }
  }
);


/* ═══════════════════════════════════════════
   5. Reservas virtuales que nadie paga
   ───────────────────────────────────────────
   Reglas pensadas para no equivocarse nunca:
   · Solo citas VIRTUALES con el pago pendiente y sin comprobante.
   · Nunca toca las que creó Blanca a mano.
   · Nunca toca nada dentro de las 12 horas previas a la sesión:
     si ya está cerca, se respeta y ella decide.
   · Avisa a las 12 horas de reservada, y recién libera a las 24.
   ═══════════════════════════════════════════ */
exports.liberarSinPago = onSchedule(
  { schedule: "every 60 minutes", timeZone: ZONA, secrets: [RESEND_API_KEY], region: "us-central1" },
  async () => {
    const ahora = Date.now();
    const snap = await db.collection("citas")
      .where("estado", "==", "reservada")
      .where("estadoPago", "==", "pendiente")
      .get();

    for (const doc of snap.docs) {
      const cita = doc.data();

      if (cita.modo !== "virtual") continue;        // presencial paga en consulta
      if (cita.creadaAMano) continue;               // la agendó ella, no se toca
      if (cita.comprobantePath) continue;           // ya subió comprobante

      const creada = cita.creada && cita.creada.toMillis ? cita.creada.toMillis() : null;
      if (!creada) continue;                        // sin fecha de creación, no arriesgamos

      const horasReservada = (ahora - creada) / 3600000;
      const faltanHoras = (momentoCita(cita).getTime() - ahora) / 3600000;

      /* Regla de oro: cerca de la hora de la cita, no se toca nada. */
      if (faltanHoras < 12) continue;

      const cuando = `${fechaLarga(cita.fecha)} a las ${hora12(Number(cita.hora))}`;

      /* ── aviso a las 12 horas ── */
      if (horasReservada >= 12 && horasReservada < 24 && !cita.avisoSinPago) {
        if (cita.correo) {
          await enviar({
            para: cita.correo,
            asunto: "Tu cita aún no está confirmada",
            html: plantilla({
              titulo: "Tu cita todavía no está confirmada",
              saludo: `Hola ${escapar(String(cita.nombre || "").split(" ")[0])}, tu horario sigue apartado, pero necesitamos el pago para confirmarlo.`,
              cuerpo: bloqueDatos([
                ["Fecha y hora", cuando],
                ["Modalidad", "Videollamada"],
                ["Valor", `$${cita.precio ?? 30}`],
              ]) + aviso(`Si no recibimos el pago o el comprobante en las próximas horas,
                el horario se liberará para que otra persona pueda tomarlo.
                Si ya transferiste, envíale el comprobante a Blanca por WhatsApp y listo.`, "ambar"),
              boton: { url: `https://wa.me/${WHATSAPP}`, texto: "Enviar mi comprobante" },
            }),
          });
        }
        /* Y le avisamos a Blanca, por si ya le pagaron por fuera del sistema */
        await enviar({
          para: AVISAR_A,
          asunto: `Se libera mañana si no confirmas · ${cita.nombre}`,
          html: plantilla({
            titulo: "Una cita se libera en 12 horas",
            saludo: `${escapar(cita.nombre)} reservó pero el pago sigue marcado como pendiente.`,
            cuerpo: bloqueDatos([
              ["Paciente", escapar(cita.nombre)],
              ["Cuándo", cuando],
              ["WhatsApp", escapar(cita.telefono)],
              ["Valor", `$${cita.precio ?? 30}`],
            ]) + aviso(`<b>Si ya te pagó</b> por transferencia o te mandó el comprobante por WhatsApp,
              márcalo en el panel antes de que pasen 12 horas. Si no, el horario se liberará solo
              y esta persona perderá su cupo.`, "ambar"),
            boton: { url: `${SITIO}/panel.html`, texto: "Registrar el pago" },
          }),
        });

        await doc.ref.update({ avisoSinPago: true });
        continue;
      }

      /* ── liberación a las 24 horas ── */
      if (horasReservada >= 24) {
        await doc.ref.update({
          estado: "cancelada",
          motivoCancelacion: "sin pago",
          canceladaEl: admin.firestore.FieldValue.serverTimestamp(),
        });
        if (cita.cupo) {
          try { await db.collection("ocupados").doc(cita.cupo).delete(); }
          catch (e) { console.error("No se liberó el cupo", cita.cupo, e); }
        }
        console.log("Liberada por falta de pago:", doc.id, cuando);

        if (cita.correo) {
          await enviar({
            para: cita.correo,
            asunto: "Liberamos tu horario",
            html: plantilla({
              titulo: "Liberamos tu horario",
              saludo: `Hola ${escapar(String(cita.nombre || "").split(" ")[0])}, como no pudimos confirmar el pago, el horario del ${cuando} quedó disponible otra vez.`,
              cuerpo: aviso(`Esto no cierra ninguna puerta: puedes volver a agendar cuando quieras,
                y si ya habías pagado o tuviste algún inconveniente, escríbele a Blanca y lo resuelven.`),
              boton: { url: `${SITIO}/agendar.html`, texto: "Agendar otra vez" },
            }),
          });
        }
      }
    }
  }
);
