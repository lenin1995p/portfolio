// ── PSICOMASTER · Asistente de chat del consultorio ──
// Extracto: validación de datos y detección de señales de crisis. El asistente es guiado
// (no improvisa respuestas): ante una señal de crisis deja de agendar y deriva a ayuda humana.
// Excerpt: input validation + crisis-signal detection in a guided (non-generative) assistant.
// WHATSAPP, decir(), opciones(), etc. se definen en otra parte / defined elsewhere.

function edadDe(fecha){
  if (!fecha) return null;
  const [a,m,d] = fecha.split('-').map(Number);
  const nace = new Date(a,m-1,d), hoy = new Date();
  let e = hoy.getFullYear() - nace.getFullYear();
  const mes = hoy.getMonth() - nace.getMonth();
  if (mes < 0 || (mes === 0 && hoy.getDate() < nace.getDate())) e--;
  return e;
}

function cedulaValida(v){
  const d = String(v||'').replace(/\D/g,'');
  if (d.length !== 10) return true;
  const prov = Number(d.slice(0,2));
  if (prov < 1 || prov > 24 || Number(d[2]) > 5) return false;
  let suma = 0;
  for (let i=0;i<9;i++){ let n = Number(d[i]); if (i%2===0){ n*=2; if(n>9) n-=9; } suma += n; }
  return ((10 - (suma % 10)) % 10) === Number(d[9]);
}

/* ─────────── señales de crisis ─────────── */
const SENALES = [
  'suicid','matarme','quitarme la vida','no quiero vivir','no quiero seguir viviendo',
  'quiero morir','morirme','acabar con mi vida','acabar con todo','hacerme daño',
  'lastimarme','cortarme','no aguanto mas','no aguanto más','ya no puedo mas','ya no puedo más',
  'desaparecer para siempre'
];
const hayCrisis = t => {
  const s = String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  return SENALES.some(x => s.includes(x.normalize('NFD').replace(/[\u0300-\u036f]/g,'')));
};


// … al recibir texto del usuario / on each user message:
function enviarTexto(){
  const v = texto.value.trim();
  if (!v) return;
  decir(esc(v), 'yo');
  texto.value = '';
  const paso = estado.paso;
  ocultarEntrada();
  if (hayCrisis(v)){ crisis(); return; }
  if (paso) paso(v);
}

function crisis(){
  ocultarEntrada();
  decir(`Gracias por decirlo. Lo que estás sintiendo es serio y no deberías atravesarlo solo.\n\n<b>Si estás en peligro ahora mismo, llama al 911</b> o ve a la emergencia del hospital más cercano. En Ecuador el 911 atiende las 24 horas y también deriva a apoyo en salud mental.\n\nSi puedes, busca a alguien de confianza y quédate acompañado.`, 'alerta');
  decir('Yo soy solo un asistente automático y no puedo acompañarte como necesitas. Blanca sí.');
  opciones([
    { texto:'Escribirle a Blanca ahora', tipo:'verde', hacer:() => window.open(`https://wa.me/${WHATSAPP}?text=${encodeURIComponent('Hola Blanca, necesito hablar con usted.')}`, '_blank', 'noopener') },
    { texto:'Agendar la cita más próxima', tipo:'fuerte', hacer:empezarCita },
    { texto:'Volver al inicio', hacer:menu }
  ]);
}

