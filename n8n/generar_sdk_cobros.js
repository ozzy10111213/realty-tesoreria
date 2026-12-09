/* Arma el código SDK del flujo «REALTY - Comisiones: generar cobros» a partir de cobros-plan.js.
 * Uso: SECRETO=<valor> node n8n/generar_sdk_cobros.js > n8n/build/cobros.sdk.js   (sin SECRETO sale redactado, para el repo). */
const fs = require('fs'), path = require('path');
const plan = fs.readFileSync(path.join(__dirname, 'cobros-plan.js'), 'utf8').replace(/if \(typeof module[^\n]*\n?/, '');
const SECRETO = process.env.SECRETO || 'REDACTADO-vive-en-n8n';
const RUTA = process.env.RUTA || 'realty-comision-cobros-REDACTADO';

const configuracion = `/* Cobros de comisión de Podio Realty. Cuando una Venta pasa a «03 Contrato firmado» (automatización de SmartSuite → webhook)
 * crea en «Cobros de Comisión» el 50 % a la firma y el 50 % a la escrituración, y le pone fecha al segundo cuando se conoce.
 * MODO: 'prueba' = sólo arma el plan (no escribe nada) · 'real' = crea los cobros y deja un comentario en la Venta.
 * La corrida manual usa MODO_MANUAL y revisa las ventas de IDS_MANUAL. */
const MODO = 'real';
const MODO_MANUAL = 'prueba';
const IDS_MANUAL = [];
/* Secreto que manda la automatización de SmartSuite en el cuerpo del aviso. En el repo va redactado; el valor vive en n8n. */
const SECRETO = '${SECRETO}';
const C = {
  ventas: '6a263e8c277b3ca4cbf8a345', cobros: '6b180924293ae90ce8af3573',
  /* Ventas */
  status: 'k6mqa1v247', comision: 'sfbb800b62', iva: 's589172201', fContrato: 'no46eb5uwm', fEscritura: 'tttul28og1', enviar: 'sca6067f21',
  /* Cobros de Comisión */
  cVenta: 's62a03754a', cConcepto: 's5a6eb1169', cFecha: 's5770659ff', cComision: 's41d4d09d8', cIva: 's6af105c43', cCobrado: 's78d3a79b2', cForma: 'se5dc904e9',
  FIRMA: 'firma', ESCRITURA: 'escritura', POR_COBRAR: 'por_cobrar',
  ACTIVOS: ['005ae3e6-98a9-4390-9d9b-5070e7ec300f', '93374ba5-eecf-4742-b69f-746d58e010ac'], ESCRITURADO: '93374ba5-eecf-4742-b69f-746d58e010ac' };
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
let body = {}; try { body = $('Webhook').first().json.body || {}; } catch (e) { body = {}; }
let esWebhook = false; try { esWebhook = $('Webhook').isExecuted; } catch (e) { esWebhook = false; }
const id = String(body.record_id || '').trim();
if (esWebhook && (body.secreto !== SECRETO || !/^[0-9a-f]{24}$/.test(id))) return [];   /* aviso ajeno o incompleto: 0 llamadas */
const modo = esWebhook ? MODO : MODO_MANUAL;
const ids = esWebhook ? [id] : IDS_MANUAL;
if (!ids.length) return [];
/* Freno de gasto: el mismo aviso sin cambios (etapa, comisión, IVA y fecha de escritura) ya se procesó: 0 llamadas. */
const firma = esWebhook ? [body.status, body.comision, body.iva, body.escritura].map(v => JSON.stringify(v == null ? '' : v)).join('|') : '';
const sd = $getWorkflowStaticData('global'); sd.firmas = sd.firmas || {};
if (esWebhook && modo === 'real' && sd.firmas[id] === firma) return [];
return ids.map(x => ({ json: { id: x, modo, real: modo === 'real', origen: esWebhook ? 'webhook' : 'manual', firma, hoy, C } }));
`;

const preparar = `/* Junta las ventas leídas y arma la lectura de sus cobros existentes (una sola llamada). */
const cfg = $('Configuración').first().json;
const ventas = $input.all().map(i => i.json).filter(v => v && v.id);
if (!ventas.length) return [];
return [{ json: { ventas, filtro: { filter: { operator: 'and', fields: [{ field: cfg.C.cVenta, comparison: 'has_any_of', value: ventas.map(v => v.id) }] } } } }];
`;

const planNodo = plan + `
const cfg = $('Configuración').first().json;
const ventas = $('Preparar').first().json.ventas;
const cobros = $input.first().json.items || [];
return planCobros(ventas, cobros, cfg.C, cfg.hoy).map(r => ({ json: r }));
`;

const altas = `/* Modo real: una sola alta en bloque con los cobros nuevos de todas las ventas (SmartSuite /records/bulk/). */
const cfg = $('Configuración').first().json;
if (!cfg.real) return [];
const items = $input.all().flatMap(i => i.json.registros || []);
return items.length ? [{ json: { alta: { items }, n: items.length } }] : [];
`;

const cambios = `/* Modo real: fecha del cobro de escrituración y palomita «Enviar solicitudes de cobro» de la venta con cobros nuevos. */
const cfg = $('Configuración').first().json;
if (!cfg.real) return [];
let altaOk = true;
try { const r = $('Crear cobros').first().json; altaOk = !r.error && Number(r.statusCode) < 300; } catch (e) { altaOk = true; }
const out = [];
for (const it of $input.all()) {
  const r = it.json;
  for (const c of r.cambios || []) out.push({ json: { url: 'https://app.smartsuite.com/api/v1/applications/' + cfg.C.cobros + '/records/' + c.cobro + '/', campos: c.campos } });
  if (r.prenderEnvio && altaOk) out.push({ json: { url: 'https://app.smartsuite.com/api/v1/applications/' + cfg.C.ventas + '/records/' + r.venta + '/', campos: { [cfg.C.enviar]: true } } });
}
return out;
`;

const comentarios = `/* Modo real, al final: un comentario en cada Venta con lo que se hizo o lo que falta capturar, y la firma del aviso
 * en la memoria del flujo para no reprocesarlo. Si el alta falló no se da por hecho ni se guarda la firma. */
const cfg = $('Configuración').first().json;
if (!cfg.real) return [];
let fallo = false;
try { const r = $('Crear cobros').first().json; fallo = !!r.error || Number(r.statusCode) >= 300 || !Array.isArray(r.body); } catch (e) { fallo = false; }
const sd = $getWorkflowStaticData('global'); sd.firmas = sd.firmas || {};
const out = [];
for (const it of $input.all()) {
  const p = it.json;
  let texto = p.comentario;
  if (fallo && p.registros.length) texto = 'Automatización (cobros de comisión): SmartSuite rechazó el alta de los cobros de esta venta; no se dio por hecho. Revisa la pestaña «Cobranza al cliente».';
  else if (cfg.origen === 'webhook' && cfg.firma && !p.problema) sd.firmas[p.venta] = cfg.firma;
  if (!texto) continue;
  out.push({ json: { comentario: { assigned_to: null, application: cfg.C.ventas, record: p.venta,
    message: { data: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: texto }] }] } } } } });
}
return out;
`;

const J = s => JSON.stringify(s);
const cred = `credentials: { httpCustomAuth: { id: 'wfJE5hPPWp9W2AJr', name: 'SmartSuite' } }`;
const code = (v, name, js, x, y) => `const ${v} = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: ${J(name)}, position: [${x}, ${y}], parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: ${J(js)} } } });`;

process.stdout.write(`import { workflow, node, trigger, expr } from '@n8n/workflow-sdk';

const webhook = trigger({ type: 'n8n-nodes-base.webhook', version: 2.1, config: { name: 'Webhook', position: [0, 0], parameters: { httpMethod: 'POST', path: ${J(RUTA)}, responseMode: 'onReceived', options: {} } } });
const manual = trigger({ type: 'n8n-nodes-base.manualTrigger', version: 1, config: { name: 'Manual (IDS_MANUAL)', position: [0, 200], parameters: {} } });
${code('configuracion', 'Configuración', configuracion, 260, 0)}
const traerVenta = node({ type: 'n8n-nodes-base.httpRequest', version: 4.4, config: { name: 'Traer venta', position: [520, 0], retryOnFail: true, maxTries: 3, waitBetweenTries: 5000, ${cred},
  parameters: { method: 'GET', url: expr("{{ 'https://app.smartsuite.com/api/v1/applications/6a263e8c277b3ca4cbf8a345/records/' + $json.id + '/' }}"), authentication: 'genericCredentialType', genericAuthType: 'httpCustomAuth', options: {} } } });
${code('preparar', 'Preparar', preparar, 780, 0)}
const traerCobros = node({ type: 'n8n-nodes-base.httpRequest', version: 4.4, config: { name: 'Traer cobros de la venta', position: [1040, 0], executeOnce: true, retryOnFail: true, maxTries: 3, waitBetweenTries: 5000, ${cred},
  parameters: { method: 'POST', url: 'https://app.smartsuite.com/api/v1/applications/6b180924293ae90ce8af3573/records/list/?limit=1000', authentication: 'genericCredentialType', genericAuthType: 'httpCustomAuth', sendBody: true, specifyBody: 'json', jsonBody: expr('{{ JSON.stringify($json.filtro) }}'), options: {} } } });
${code('plan', 'Plan de cobros', planNodo, 1300, 0)}
${code('altas', 'Altas', altas, 1560, -160)}
const crear = node({ type: 'n8n-nodes-base.httpRequest', version: 4.4, config: { name: 'Crear cobros', position: [1820, -160], retryOnFail: true, maxTries: 5, waitBetweenTries: 5000, onError: 'continueRegularOutput', ${cred},
  parameters: { method: 'POST', url: 'https://app.smartsuite.com/api/v1/applications/6b180924293ae90ce8af3573/records/bulk/', authentication: 'genericCredentialType', genericAuthType: 'httpCustomAuth', sendBody: true, specifyBody: 'json', jsonBody: expr('{{ JSON.stringify($json.alta) }}'), options: { response: { response: { fullResponse: true } } } } } });
${code('cambios', 'Cambios', cambios, 1560, 0)}
const aplicar = node({ type: 'n8n-nodes-base.httpRequest', version: 4.4, config: { name: 'Aplicar cambios', position: [1820, 0], retryOnFail: true, maxTries: 2, waitBetweenTries: 5000, onError: 'continueRegularOutput', ${cred},
  parameters: { method: 'PATCH', url: expr('{{ $json.url }}'), authentication: 'genericCredentialType', genericAuthType: 'httpCustomAuth', sendBody: true, specifyBody: 'json', jsonBody: expr('{{ JSON.stringify($json.campos) }}'), options: {} } } });
${code('comentarios', 'Comentarios', comentarios, 1560, 160)}
const comentar = node({ type: 'n8n-nodes-base.httpRequest', version: 4.4, config: { name: 'Comentar en la venta', position: [1820, 160], retryOnFail: true, maxTries: 2, waitBetweenTries: 5000, onError: 'continueRegularOutput', ${cred},
  parameters: { method: 'POST', url: 'https://app.smartsuite.com/api/v1/comments/', authentication: 'genericCredentialType', genericAuthType: 'httpCustomAuth', sendBody: true, specifyBody: 'json', jsonBody: expr('{{ JSON.stringify($json.comentario) }}'), options: {} } } });

const solicitar = node({ type: 'n8n-nodes-base.executeWorkflow', version: 1.2, config: { name: 'Mandar solicitud hoy', position: [2060, 160], executeOnce: true, onError: 'continueRegularOutput',
  parameters: { workflowId: { __rl: true, mode: 'id', value: 'jkLrtONoPeEeFPz6' }, workflowInputs: { mappingMode: 'defineBelow', value: {} }, mode: 'once', options: { waitForSubWorkflow: false } } } });

export default workflow('realty-comisiones-generar-cobros', 'REALTY - Comisiones: generar cobros')
  .add(webhook).to(configuracion)
  .add(manual).to(configuracion)
  .add(configuracion).to(traerVenta).to(preparar).to(traerCobros).to(plan)
  .add(plan).to(altas).to(crear)
  .add(plan).to(cambios).to(aplicar)
  .add(plan).to(comentarios).to(comentar).to(solicitar);
`);
