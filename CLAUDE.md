# CLAUDE.md — realty-tesoreria

## Reglas comunes (Gustavo Acosta · Podio) — versión corta

> Copia generada desde el repo `ozzy10111213/CODE` (`reglas/bloque-comun.md`) con `reglas/sincronizar.py`.
> No se edita aquí: se cambia allá y se sincroniza. Si choca con lo de abajo, manda lo del proyecto, salvo la sección 2 (seguridad), que nunca se relaja.

**1. Dónde estoy (antes de todo)** — correr `hostname -s`:
- `MacBook-Air` y la carpeta dentro de `~/Developer/CODE` → valen además las reglas completas de `~/Developer/CODE/CLAUDE.md`.
- **Nube** (Claude Code en la web o rutina: `CLAUDE_CODE_REMOTE=true`, o no existe `~/Developer/CODE`) → **no detenerse**.
  Trabajar sólo en este repo. No existen `~/Secretos`, `~/.netrc` ni el alias SSH de Hostinger: las claves llegan como
  *network secrets* o variables del entorno de la nube, y lo que se publica lo despliega GitHub Actions.
  Trabajar en una rama; a `main` sólo con OK. Si una tarea de verdad necesita la MacBook, decirlo y no improvisar.
- `dev-server` (Mac mini) o la carpeta `CODE-viejo-NO-USAR` → avisar y no tocar nada.

**2. Seguridad — siempre, en cualquier máquina**
- No borrar archivos, registros, campos ni tablas sin OK explícito.
- No escribir en SmartSuite (crear/editar/borrar) salvo que se pida explícitamente; no tocar su esquema sin OK.
- Producción (sitios, `clasp push`/deploy, flujos de n8n publicados) sólo con OK, mostrando antes qué cambia.
- Operaciones masivas: plan completo + prueba en seco antes de ejecutar.
- Nunca mostrar ni escribir claves en código, docs, commits ni respuestas.

**3. Cómo trabajar**
- En español, ejecutivo y sin jerga: qué pasó, qué significa y qué tiene que hacer Gustavo.
- Todo objeto externo que se mencione o se toque va con su link directo.
- Lo técnico lo decide Claude; a Gustavo sólo se le preguntan decisiones de negocio.
- Lo que se pide se construye completo en la sesión (nada «para después»), probando cada tanda de punta a punta.
- **Leer páginas web:** primero el lector del VPS, con el conector de n8n: `execute_workflow` del flujo «SISTEMA - Leer
  página web (Crawl4AI)» (`ihXKYy7waMinS9eP`), `executionMode` `production`, `triggerNodeName` `Recibir URL`,
  `inputs.webhookData = {"method":"POST","body":{"url":"…","modo":"completo"}}`; luego `get_workflow_execution` con
  `includeData` y `nodeNames: ["Armar respuesta"]` (`ok` + `markdown`, o `error`). Si falla o no hay conector de n8n,
  WebFetch. **Nunca Firecrawl** (gasta créditos; desconectado el 23-nov-2026). Para buscar en internet, WebSearch.

**4. SmartSuite: presupuesto de llamadas** — el workspace sólo tiene **25,000 llamadas a la API al mes** para todo
(n8n, Apps Script, scripts, rutinas, conector). Todo diseño debe gastar lo mínimo: calcular llamadas/mes antes de
publicar (si pasa de 1,000, avisar y rediseñar); flujos programados revisan primero la fuente barata y sólo llaman a
SmartSuite si hay trabajo nuevo (corrida en vacío = 0 llamadas); preferir eventos/webhooks a sondeos; filtrar del lado
de SmartSuite; caché de catálogos y esquema; escribir en lote (`bulk`); reintentos con tope. Detalle en `CLAUDE.md` raíz.

**5. Al cerrar** — actualizar el handoff/bitácora del proyecto, commit y push; `git status` limpio.

Reglas completas (SmartSuite, n8n, Apps Script, credenciales, mapa de proyectos): repo privado `ozzy10111213/CODE` → `CLAUDE.md`.

Cobranza de **comisiones de venta de Podio Realty**: al firmarse el contrato de una Venta se generan sus cobros
(50 % a la firma, 50 % a la escrituración) y al propietario se le manda la solicitud de pago por correo desde hola@.
Repo: `ozzy10111213/realty-tesoreria` (privado). Bitácora y pendientes: `HANDOFF-tesoreria.md` (leer antes de proponer nada).

## Cómo encaja
```
SmartSuite › Ventas (Realty): la Venta pasa a «03 Contrato firmado»
   │ automatización «Venta firmada > Cobros de comisión» (aviso con secreto)
   ▼
n8n «REALTY - Comisiones: generar cobros»  ──► crea 2 registros en «Cobros de Comisión» y comenta en la Venta
   ▼
n8n «REALTY - Comisiones: solicitudes de cobro» (al generarse los cobros y diario 9:15) ──► correo al propietario desde hola@
```

## Reglas del proyecto
- **Los correos a propietarios están activos desde el 8-dic-2026** (OK de Gustavo): `MODO = 'real'`, flujo publicado. Sólo salen de
  ventas con el interruptor «Enviar solicitudes de cobro» prendido; van al propietario y a administracion@podiorealty.com, sin CC.
  Cambios al texto, a los destinatarios o a los tiempos: mostrar a Gustavo antes de publicar. Para probar sin tocar a nadie:
  `MODO=prueba` (todo llega sólo a gacosta@).
- Comisión **sin IVA** por defecto; con IVA sólo si la Venta tiene prendido «Comisión más IVA» (16 % aparte).
- No está decidido a qué cuenta se deposita: el correo no trae datos bancarios (pide responder para recibirlos).
- «Cobros de Comisión» = lo que se le cobra al propietario. «Repartos de Comisión» = cómo se reparte adentro. No mezclar.
- La lógica vive en `n8n/*.js` con sus pruebas (`node n8n/cobros-plan.test.js`, `node n8n/solicitudes-correo.test.js`);
  el flujo se arma con `node n8n/generar_sdk_*.js` y se sube con el conector de n8n. El secreto del aviso vive sólo en
  n8n y en la automatización de SmartSuite: en el repo va redactado.
