# Lenin Paredes — Portafolio de software / Software Portfolio

**Desarrollador full-stack · IA aplicada · Bilingüe ES/EN**
Derby, Kansas (EE. UU.) · Origen: Tena, Napo, Ecuador · GitHub: [@lenin1995p](https://github.com/lenin1995p)

> 🇪🇸 Este repositorio muestra **fragmentos escogidos** de mis proyectos en producción. El código completo de cada app está en repositorios **privados** porque son productos reales con usuarios y datos. Puedo mostrarlo en vivo en una entrevista.
>
> 🇺🇸 This repo shows **selected excerpts** from my production projects. The full source of each app lives in **private** repositories because they are real products with real users and data. Happy to walk through it live in an interview.

---

## Proyectos / Projects

| Proyecto | Qué es / What it is | Stack | Estado / Status |
|---|---|---|---|
| **PSICOMASTER** | Plataforma para un consultorio de psicología: agenda, pagos, videollamada, historia clínica / Psychology practice platform: booking, payments, video sessions, clinical records | Firebase (Firestore, Auth, Storage, Cloud Functions), Daily.co, Resend | ✅ En uso con pacientes reales / In production |
| **Chasqui Tena** | Delivery de comida (PWA) con 4 apps: cliente, restaurante, repartidor, admin / Food-delivery PWA with 4 role apps | Firestore + reglas de seguridad, Cloudflare Workers, Web Push, cron | ✅ En línea / Live |
| **Portal Batan Loma** | Portal comunitario con mapa GPS de lotes, rutas sin internet y panel de directiva / Community portal with GPS lot map, offline routing and board panel | Next.js 14 + TypeScript, Supabase (Postgres + RLS), MapLibre, Cloudflare Pages | ✅ En línea / Live |
| **Sacha Llakta Recetas** | Recetario bilingüe comunitario con moderación y traducción por IA, y exportación a libro KDP / Bilingual community cookbook with AI moderation & translation, KDP book export | Cloudflare Workers, D1 (SQLite), R2, Workers AI, Images, pdf-lib | ✅ En línea / Live |
| **Sacha Llakta Viáticos** | SaaS de viáticos con OCR de recibos y suscripciones Stripe / Per-diem SaaS with receipt OCR and Stripe billing | Firebase, Cloud Vision, Stripe, Resend, PWA | 🗄️ Retirado nov 2026 / Retired |

Más / More: **Ñawi** (app de viajes con IA, Next.js + Vercel), **Napo Taxi** (prototipo de despacho de taxis, MapLibre), **sachallakta.com** (portal de todas las apps, Cloudflare Worker), **Tienda** (e-commerce Next.js 16 + Supabase, en pausa).

---

## Fragmentos de código / Code samples

| Archivo / File | Lo que demuestra / What it shows |
|---|---|
| [`samples/recetas/translate.js`](samples/recetas/translate.js) | Prompt de traducción culinaria con glosario de Ecuador y validación estricta de la respuesta del LLM / Culinary translation prompt with a dialect glossary and strict LLM output validation |
| [`samples/recetas/ai.js`](samples/recetas/ai.js) | Modelo de IA configurable con respaldo y extracción robusta de JSON / Configurable model with fallback and robust JSON extraction |
| [`samples/recetas/moderation.js`](samples/recetas/moderation.js) | Antispam por reglas + revisión con IA / Rule-based anti-spam + AI review |
| [`samples/chasqui-tena/web-push.js`](samples/chasqui-tena/web-push.js) | Web Push cifrado implementado a mano (RFC 8291 + VAPID) con Web Crypto / Hand-rolled encrypted Web Push |
| [`samples/chasqui-tena/cron-alertas.js`](samples/chasqui-tena/cron-alertas.js) | Escalamiento automático de pedidos atascados / Automatic escalation of stuck orders |
| [`samples/chasqui-tena/firestore.rules.excerpt`](samples/chasqui-tena/firestore.rules.excerpt) | Control de acceso por roles y suscripción sin contraseñas / Role- and subscription-based access without passwords |
| [`samples/batan-loma/routing.ts`](samples/batan-loma/routing.ts) | Grafo de calles + Dijkstra en el teléfono, sin internet / Street graph + Dijkstra, fully offline |
| [`samples/batan-loma/offline.ts`](samples/batan-loma/offline.ts) | Cola de cambios sin conexión / Offline write queue |
| [`samples/batan-loma/cedula.ts`](samples/batan-loma/cedula.ts) | Validación de cédula ecuatoriana (módulo 10) / Ecuadorian national-ID checksum |
| [`samples/viaticos/ocr-total.js`](samples/viaticos/ocr-total.js) | Lectura del total de recibos sobre OCR, con comprobación aritmética / Receipt-total extraction with arithmetic cross-check |
| [`samples/psicomaster/ARQUITECTURA.md`](samples/psicomaster/ARQUITECTURA.md) | Arquitectura de la plataforma clínica / Clinical platform architecture |
| [`samples/psicomaster/asistente-crisis.js`](samples/psicomaster/asistente-crisis.js) | Asistente guiado con detección de señales de crisis / Guided assistant with crisis-signal detection |
| [`samples/psicomaster/cloud-functions.js`](samples/psicomaster/cloud-functions.js) | Sala de video desde el servidor y liberación de reservas no pagadas / Server-side video rooms and unpaid-booking release |

---

## Cómo trabajo / How I work

🇪🇸 Construyo con **desarrollo asistido por IA** (Claude): yo defino el producto y las reglas del negocio, tomo las decisiones de arquitectura, seguridad y costos, pruebo en teléfonos reales, despliego y mantengo. Trabajo desde un iPhone y una laptop con Kali Linux (CLI: git, Firebase CLI, Wrangler, Node).

🇺🇸 I build with **AI-assisted development** (Claude): I define the product and business rules, make the architecture, security and cost decisions, test on real phones, deploy and maintain. I work from an iPhone and a Kali Linux laptop (CLI: git, Firebase CLI, Wrangler, Node).

## Contacto / Contact
leninp@sachallakta.com · [sachallakta.com](https://sachallakta.com)
