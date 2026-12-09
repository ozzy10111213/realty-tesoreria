# HANDOFF — cobranza de comisiones de Podio Realty

## Resumen vigente (8-dic-2026, noche): TODO ACTIVO
- Cobros: se generan solos al pasar la Venta a «03 Contrato firmado» (50 % firma con fecha de ese día, 50 % escrituración).
- Correos: en real. Solicitud de la firma el mismo día; aviso previo (7 días) y solicitud de la escrituración; recordatorio semanal
  de lo vencido, el primero al menos 7 días después de la solicitud. Sólo ventas con el interruptor prendido.
  De hola@, Para = propietario + administracion@podiorealty.com (grupo que reenvía a Mireya y Gustavo), sin CC.
- Vistas de Ventas con el interruptor y «Comisión Vencida ($)». Detalle y pruebas: secciones fechadas al final.
- Pendientes (decisiones de Gustavo): cuenta bancaria en el correo; VTA247 con interruptor apagado; 25 repartos viejos mezclados;
  botón «Recibo de comisión» del robot de ofertas (requiere MacBook); 43 ventas anteriores sin cobros registrados.
- Sin ver en vivo: el disparo generar cobros → solicitudes (próxima firma real; la corrida de 9:15 es el respaldo).

## Estado al 8-dic-2026 (mañana; histórico)
**Hecho y en producción**
- SmartSuite › Ventas (`6a25f62be026c1cdd8c69dbf`): tabla **Cobros de Comisión** `6b180924293ae90ce8af3573`
  (Venta `s62a03754a`, Concepto `s5a6eb1169` firma/escritura/otro, Fecha de Cobro `s5770659ff`, Comisión `s41d4d09d8`,
  IVA `s6af105c43`, Total `sa6c726358`, Cobrado `s78d3a79b2`, Saldo `s8bc8a5bd9`, Forma del Pago `se5dc904e9`
  por_cobrar/spei/cheque/efectivo, Fecha en que se Cobró `s9e536ece2`, Comprobante `s098535cf7`, Notas `s62669b7d5`).
- Tabla Ventas `6a263e8c277b3ca4cbf8a345`: pestaña **«Cobranza al cliente»** (Porcentaje `sd4cb2604a`, Comisión más IVA
  `s589172201`, Comisión Venta `sfbb800b62`, Comisión a Cobrar `sb6d1f06d4`, Cobrada `sf4a9a4bac`, Por Cobrar
  `s1c7592308`, Enviar solicitudes de cobro `sca6067f21`, lista de cobros `sfgrq9b3`) y pestaña **«Repartición interna»**
  (antes «Pagos de Comisiones»; la tabla «Abonos de Comision» `6a3c5b1e76774ed8df227549` ahora se llama «Repartos de Comisión»).
- n8n **«REALTY - Comisiones: generar cobros»** `gLgs2Meuc8nHCoQg` (publicado). Lo dispara la automatización de SmartSuite
  **«Venta firmada > Cobros de comisión»** `e560f1d0-3fd6-4000-93ec-8ca3b1388805`: cuando la etapa pasa a 03/04 o cambian
  el Porcentaje o «Comisión más IVA». Crea lo que falte sin duplicar, prende la palomita de envío y comenta en la Venta.
  Si falta el porcentaje, no crea nada y lo dice en un comentario. Gasto: 3 a 5 llamadas por venta firmada.
- Cobros creados: VTA239 y VTA240 ($51,200 + $51,200 cada una) y VTA247 ($40,250 + $40,250, el segundo sin fecha).

**Construido, en prueba, sin publicar**
- n8n **«REALTY - Comisiones: solicitudes de cobro»** `jkLrtONoPeEeFPz6`: diario 9:15, desde hola@ (credencial
  `holaPodioGmail01`), responder a administracion@podiorealty.com (hola@ cae en respond.io; decisión de Gustavo, 8-dic), copia a Gustavo, Mireya y hola@; bitácora en la data table `SVhZm0QilfvPim5J`
  (solución `realty-comisiones`). Avisa 7 días antes, manda la solicitud al llegar la fecha (una vez) y un recordatorio
  por semana. `MODO = 'prueba'`: sólo a gacosta@. El 8-dic se mandaron 3 muestras a Gustavo.
  Gasto en real: 1 llamada al día sin trabajo, 3 con correos (menos de 100 al mes).

## Para pasarlo a real (sólo con OK de Gustavo a la muestra)
1. `MODO = 'real'` en el nodo «Configuración» (o `MODO=real node n8n/generar_sdk_solicitudes.js`) y publicar el flujo.
2. Ojo: al publicarlo, la primera mañana saldrán las solicitudes de la firma de VTA239, VTA240 y VTA247.

## Pendientes de Gustavo
- Aprobar (o corregir) el correo de muestra.
- A qué cuenta se deposita la comisión (hoy el correo pide responder para recibir los datos bancarios).
- Capturar Porcentaje de Comisión en VTA249, VTA250, VTA251, VTA261 y VTA262: al capturarlo se generan solos sus cobros.
- La tabla «Repartos de Comisión» trae 25 registros viejos que mezclan cobros al propietario con repartos internos:
  revisar cuáles son cobros reales para pasarlos a «Cobros de Comisión».
- El botón «Recibo de comisión» del robot de ofertas sigue con la lógica anterior (lee `s8dcf79a90`); cambiarlo requiere
  la MacBook (clasp).

## Notas técnicas
- SmartSuite no deja disparar por cambio de un campo de fecha: la fecha del cobro de escrituración se pone al pasar a
  «04 Escriturado»; mientras, el flujo de correos toma la Fecha de Escritura de la Venta.
- Las condiciones del disparador sólo admiten un grupo (no «A y (B o C)»): el filtro por etapa lo hace n8n.

## 8-dic-2026 (tarde): grupo de Google para las respuestas
- Gustavo pidió que las respuestas no lleguen a hola@ (cae en respond.io). Se creó en Google Workspace el grupo
  **administracion@podiorealty.com** («Administración Podio Realty»): acepta remitentes externos, sólo entra quien se invita,
  miembros gacosta@podiocapital.com, mjardines@podiorealty.com y hola@podiocapital.com.
- Probado con un correo desde una cuenta externa: llegó al buzón de Gustavo. El flujo de n8n de la prueba quedó archivado.
- El flujo de solicitudes sigue en prueba y sin publicar, esperando el OK de Gustavo al correo.
- 8-dic (tarde): Gustavo confirmó **4 % en todas** (incluidas las de su familia y la suya, UP 203). Se capturó 4 % en VTA249,
  250, 251, 261 y 262 y quedaron sus cobros. Al capturar las cinco a la vez SmartSuite respondió «Too many requests» en
  cuatro: «Crear cobros» ahora reintenta (5 veces, 5 s) y se reprocesaron. En esas cuatro ventas quedó un comentario
  viejo de «SmartSuite rechazó el alta», ya superado. Pendiente: VTA247 (Tejocotes) está al 3.5 %, falta que Gustavo confirme.

## 9-dic-2026: interruptor y comisión vencida en las vistas
- Campo nuevo en Ventas, pestaña «Cobranza al cliente»: **«Comisión Vencida ($)»** `sb5f90624c` (rollup: suma del Saldo `s8bc8a5bd9`
  de los cobros con Fecha de Cobro ≤ hoy y Forma del Pago «Por cobrar»). Verificado: 8 ventas, total $406,850.
- Columnas «Enviar solicitudes de cobro» `sca6067f21` y «Comisión Vencida ($)» agregadas a las vistas de Ventas: «Todos»
  `6a263e8c277b3ca4cbf8a3cf`, «Ventas Activos» `6a263e8c277b3ca4cbf8a3d0` y las personales «Todos GA» / «Activas GA».
- No se agregó «Comisión por Cobrar ($)» a las vistas: en las 43 ventas viejas (sin cobros registrados) muestra la comisión completa
  como pendiente y confunde.
- Por confirmar: que el rollup con filtro «hoy» se recalcule solo cuando un cobro pasa su fecha (revisar cuando venza el siguiente).

## 8-dic-2026 (noche): destinatarios del correo
- Gustavo: el correo sale de hola@ y va dirigido (Para) al propietario y a administracion@podiorealty.com; **sin CC** a nadie
  (el grupo ya reenvía a Mireya y a él). Hecho en el flujo (sin publicar, MODO prueba): `COPIA = ['administracion@…']` y el nodo
  «Enviar correo» une `para + cc` en el Para, sin `ccList`. No se pudo ver en una corrida de prueba (en prueba todo va sólo a gacosta@).
- Vistas «Todos» y «Ventas Activos» con el formato que él armó: ID Venta, comentarios, Propietario, Status, Precio, Comisión Venta,
  Comisión Vencida, interruptor. Saldo del cobro (`s8bc8a5bd9`) sin decimales.
- **Solicitud el mismo día de la firma** (pedido de Gustavo): «generar cobros» llama a «solicitudes de cobro» al terminar (nodo «Mandar solicitud hoy»
  → disparador «Al generarse cobros»). La bitácora evita repetir con la corrida de 9:15. Ambos cambios están en BORRADOR en n8n:
  falta publicar los dos flujos (con OK) y probar de punta a punta. Para la firma no existe aviso «previo»: el cobro nace el día de la firma.

## ACTIVADO el 8-dic-2026, 7:10 PM (OK de Gustavo: «adelante con todo»)
- «solicitudes de cobro» `jkLrtONoPeEeFPz6` publicado en **MODO real** (zona horaria CDMX); «generar cobros» `gLgs2Meuc8nHCoQg` republicado con la llamada.
- Para apagar de emergencia: despublicar `jkLrtONoPeEeFPz6` o apagar el interruptor de la venta.
- Prueba final en modo prueba (ejecución 176723): 5 correos a gacosta@, bitácora correcta. Primer envío real: 9-dic 9:15 AM, 7 ventas
  (VTA239, 240, 249, 250, 251, 261, 262; VTA247 con interruptor apagado por Gustavo), $366,600.
- Primer recordatorio: al menos 7 días después de la solicitud (nodo «Avisos enviados» anota también la semana siguiente).
- Sin probar en vivo: la llamada generar cobros → solicitudes (se verá en la próxima firma real) y el Para con administracion@ (primer envío real).
- Pendiente: mensaje informativo para Mireya en «Realty Sistemas», con capturas (pedido de Gustavo).
- **Piloto real 8-dic 7:15 PM** (pedido de Gustavo, con su AP 203 / VTA249): ejecución 176748, 1 correo real de hola@, Para = propietario +
  administracion@, sin CC; llegó al buzón de Gustavo; bitácora en modo real (solicitud, vencido-5 y vencido-6). VTA249 ya no sale el 9-dic;
  el primer envío de las 9:15 será de 6 ventas. Se hizo limitando en borrador «Ventas con solicitud» a esa venta y revirtiendo enseguida.
- **Prueba de cierre por pago (8-dic, VTA249):** se registró un pago de prueba ($74,000, SPEI) en el cobro de la firma → «Comisión Vencida» quedó
  vacía, «Comisión Cobrada» $74,000 y la corrida (176758) no encontró nada por avisar. Se revirtió a Por Cobrar / $0. Gustavo confirmó que
  administracion@ les llega a Mireya y a él. Falta ver en vivo sólo el disparo generar cobros → solicitudes (próxima firma real).
- **Primer envío programado, 9-dic 9:15 AM** (ejecución 179563): 6 solicitudes reales enviadas sin errores (VTA239, 240, 250, 251, 261, 262) y
  bitácora escrita (18 filas, con la semana siguiente anotada). Próximo recordatorio de cada una: al menos 7 días después.
- **9-dic-2026 (tarde): propietarios como «Prospecto» en respond.io.** No era copia a hola@: respond.io registra todo correo que
  sale de hola@ y creó un contacto «Prospecto» por propietario. Con OK de Gustavo, «solicitudes de cobro» ahora llama tras enviar
  al subflujo `RFE8r2KFNJw4efQQ` («Correos del robot: no son prospectos», repo realty-agente-whatsapp) que los marca «Tipo: No es
  prospecto». Nodos nuevos: «Correos para respond.io» → «Marcar en respond.io» (no esperan; no cambian correo ni bitácora).
  Publicado (versión 7d8326b4). Los 6 contactos de hoy y el de gacosta@ ya quedaron corregidos.
