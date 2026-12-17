# CONDOMINIO 360 – Extensiones fases 9 a 15 (17-12-2026)

Guía de implementación (Docs): https://claude.ai/artifact/5x3eivpTCsV97pvCvzTfbW
Base revisada: repo alvarochirino/condominio360, commit 9bd2b13 (fases 0–8 cerradas). Referencia: KuraVet/PetVida 0.3.0 (zip), sólo lectura.

| Fase | Rama | Contenido |
|---|---|---|
| prep | chore/extensiones-fase-9 | CLAUDE.md §7 «Extensiones aprobadas», docs/EXTENSIONES-FASE-9.md, ADR 0004 mascotas, referencias/ en .gitignore |
| 9 | feat/fase-9-paqueteria-llamadas | ParcelOption (descripción/empresa), foto del guardia (files), aviso con foto; EmergencyContact (Adm., Bomberos 119, Policía 110, Ambulancia 118), tono simulado sólo portería/adm. |
| 10 | feat/fase-10-velatacuses | Renombre changos → velatacuses (textos y ruta; valores de base changuito/joven se mantienen) |
| 11 | feat/fase-11-servicios | Categorías: asistencia inmediata, mantenimiento y cambio de look, muebles y equipos electrónicos; paseo de mascotas sale |
| 12 | feat/fase-12-ecoresidente | Verde con dos pestañas; EcoAction/EcoActionLog; iteración 2: retos, validación, ranking opt-in, movilidad desde SMART CHARGE |
| 13 | feat/fase-13-velatacuses-juego-canal | KidsContentKind PRINCIPIO y CANAL; SafeVideoPlayer (WebView sin toques, capa al terminar/pausar); alternativa MP4 con expo-video |
| 14 | feat/fase-14-mascotas | ModuleKey PETS; Pet, PetVaccination, PetTreatment/PetDose, PetServiceItem, PetBooking, PetTip, VetContact; página web Mascotas |
| 15 | feat/fase-15-navegacion | TabBar propia en dos filas: Inicio, Pagos, [Cargar], Reservar, Más / Verde, Servicios, Mascotas, Velatacuses |

Pendiente de confirmar: singular de velatacuses y nombres de grupos de edad; nombre del juego y del canal; YouTube/Vimeo/archivos propios; teléfonos reales; proveedores y precios de mascotas y servicios; foto de paquete obligatoria o configurable.
