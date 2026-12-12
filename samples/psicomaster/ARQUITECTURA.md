# PSICOMASTER — Arquitectura / Architecture

Plataforma web para el consultorio de psicología PsicoMaster (Tena, Ecuador), con pacientes en Ecuador y en EE. UU.
Web platform for the PsicoMaster psychology practice (Tena, Ecuador), serving patients in Ecuador and the US.

**En producción / In production:** `psicomaster-ec.web.app` · dominio propio `blancatroya.com`
**Código / Code:** repositorio privado (datos clínicos) / private repository (clinical data)

## Partes / Parts
- **Asistente de chat guiado**: agenda contra el mismo calendario y dispara los mismos correos que la web; detecta señales de crisis y deriva al 911 y a la psicóloga / guided chat assistant that books and detects crisis signals
- **Sitio público** con mensaje diario rotativo que la psicóloga escribe desde su panel / public site with a rotating daily message
- **Agendamiento en 4 pasos**: validación de cédula, detección de paciente menor de edad, pago (PayPhone o transferencia con comprobante subido a Storage) / 4-step booking with ID validation, minor detection and payment
- **Panel privado**: calendario mensual, reprogramar, abrir y bloquear horarios, contabilidad con informe mensual en Excel y PDF, solicitudes de empresas / private dashboard: calendar, rescheduling, availability, monthly accounting reports
- **Historia clínica única y acumulativa** por paciente, que replica el formato oficial en papel; exporta a PDF y Word con membrete; guardado automático y funcionamiento sin internet (caché de Firestore) / single cumulative clinical record per patient, PDF/Word export, autosave, offline cache
- **Sala de sesión**: videollamada Daily.co incrustada con la ficha al lado y temporizador de 60 min; grabación opcional con consentimiento, guardada solo en el equipo local / embedded video session with side-by-side record and timer; optional consented local recording
- **Cloud Functions**: correos de confirmación, recordatorios 24 h y 2 h, creación automática de la sala de video, liberación de reservas no pagadas / confirmations, reminders, auto-created video rooms, release of unpaid holds

## Decisiones de diseño / Design decisions
- **Privacidad primero**: dos roles; solo la psicóloga ve el contenido clínico, el técnico (yo) no; registro público desactivado; Gemini y Analytics apagados / two roles, clinical content hidden from the technical admin
- **Paciente recurrente**: se une por cédula, teléfono (últimos 9 dígitos), correo o nombre + fecha de nacimiento; la web pública nunca consulta la base de pacientes / returning-patient matching done only on the dashboard side
- **Video**: Jitsi incrustado se cortaba a los 5 min → migración a Daily.co (10.000 min gratis/mes, la clave se queda en el servidor) / migrated from Jitsi to Daily.co after a 5-minute embed limit
- **Pagos**: Stripe no opera en Ecuador → PayPhone + transferencia a Banco Pichincha / Stripe unavailable in Ecuador → PayPhone
