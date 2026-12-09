/* Arma el código SDK del flujo «REALTY - Comisiones: solicitudes de cobro» a partir de solicitudes-correo.js.
 * Uso: node n8n/generar_sdk_solicitudes.js > n8n/solicitudes.sdk.js   (MODO=real para la versión que sí escribe al propietario). */
const fs = require('fs'), path = require('path');
const logica = fs.readFileSync(path.join(__dirname, 'solicitudes-correo.js'), 'utf8').replace(/if \(typeof module[^\n]*\n?/, '');
const [logAvisar, logCorreos] = (() => { const i = logica.indexOf('\nfunction armarCorreos'); return [logica.slice(0, i) + '\n', logica.slice(i + 1)]; })();
const MODO = process.env.MODO === 'prueba' ? 'prueba' : 'real';   /* en real desde el 8-dic-2026 (OK de Gustavo) */
const J = (s) => JSON.stringify(s);
const cred = "credentials: { httpCustomAuth: { id: 'wfJE5hPPWp9W2AJr', name: 'SmartSuite' } }";
const code = (v, name, js, x, y) => `const ${v} = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: ${J(name)}, position: [${x}, ${y}], parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: ${J(js)} } } });`;
const lista = (v, name, tabla, cuerpo, x, extra) => `const ${v} = node({ type: 'n8n-nodes-base.httpRequest', version: 4.4, config: { name: ${J(name)}, position: [${x}, 0], ${extra || ''}retryOnFail: true, maxTries: 3, waitBetweenTries: 5000, ${cred},
  parameters: { method: 'POST', url: 'https://app.smartsuite.com/api/v1/applications/${tabla}/records/list/?limit=1000', authentication: 'genericCredentialType', genericAuthType: 'httpCustomAuth', sendBody: true, specifyBody: 'json', jsonBody: expr(${J(cuerpo)}), options: { timeout: 120000 } } } });`;

const configuracion = `/* Solicitudes de cobro de comisión al propietario (Podio Realty), cada mañana.
 * MODO: 'prueba' = todo llega sólo a PRUEBA_PARA (nada al propietario) · 'real' = va dirigido (Para) al propietario y a COPIA = administracion@, el grupo que reenvía a Mireya y Gustavo; sin CC.
 * En 'real' desde el 8-dic-2026, con el OK de Gustavo. */
const MODO = '${MODO}';
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Mexico_City' }).format(new Date());
const C = {
  /* Ventas */
  enviar: 'sca6067f21', status: 'k6mqa1v247', CANCELADA: 'a00d77bf-8463-4641-a395-f433db90c50d', fContrato: 'no46eb5uwm', fEscritura: 'tttul28og1',
  propietario: 'sc7470e687', precio: 'qj3oowe73d', porcentaje: 'sd4cb2604a', comisionACobrar: 'sb6d1f06d4',
  /* Cobros de Comisión */
  cVenta: 's62a03754a', cConcepto: 's5a6eb1169', cFecha: 's5770659ff', cComision: 's41d4d09d8', cIva: 's6af105c43', cCobrado: 's78d3a79b2', cForma: 'se5dc904e9',
  POR_COBRAR: 'por_cobrar', ESCRITURA: 'escritura',
  /* Propietarios */
  pEmail: 'uhh69ksz7o' };
return [{ json: { MODO, HOY: hoy, DIAS_ANTES: 7, C,
  PRUEBA_PARA: 'gacosta@podiocapital.com',
  COPIA: ['administracion@podiorealty.com'],
  RESPONDER_A: 'administracion@podiorealty.com', REMITENTE: 'Podio Realty', SOLUCION: 'realty-comisiones',
  filtroVentas: { filter: { operator: 'and', fields: [{ field: C.enviar, comparison: 'is', value: true }] } },
  filtroCobros: { filter: { operator: 'and', fields: [{ field: C.cForma, comparison: 'is', value: C.POR_COBRAR }] } } } }];
`;
const ventas = `/* Ventas con la palomita «Enviar solicitudes de cobro». Si no hay ninguna, el flujo termina aquí (1 sola llamada). */
const cfg = $('Configuración').first().json;
const ventas = ($input.first().json.items || []).filter(v => v[cfg.C.enviar] === true);
return ventas.length ? [{ json: { ventas } }] : [];
`;
const porAvisar = logAvisar + `
const cfg = $('Configuración').first().json;
const ventas = $('Ventas con solicitud').first().json.ventas;
const cobros = $input.first().json.items || [];
return cobrosPorAvisar(ventas, cobros, cfg.C, cfg.HOY, cfg.DIAS_ANTES).map(x => ({ json: Object.assign({ modo: cfg.MODO }, x) }));
`;
const correos = logCorreos + `
const cfg = $('Configuración').first().json;
const pendientes = $('¿Ya se avisó?').all().map(i => i.json);
const ventas = $('Ventas con solicitud').first().json.ventas;
const propietarios = $input.first().json.items || [];
return armarCorreos(pendientes, ventas, propietarios, cfg.C, cfg).map(x => ({ json: x }));
`;
const enviados = `/* Una fila por aviso mandado, para la bitácora (evita repetirlo).
 * Si la solicitud salió junto con el recordatorio de la semana en curso (cobro que ya estaba vencido), se anota también
 * la semana siguiente: así el primer recordatorio llega al menos 7 días después de la solicitud. */
const correos = $('Armar correos').all();
const enviados = $input.all();
const salida = [];
for (let i = 0; i < enviados.length; i++) {
  if (!enviados[i].json.id) continue;   /* Gmail no confirmó el envío */
  const origen = correos[enviados[i].pairedItem ? enviados[i].pairedItem.item ?? i : i] || correos[i];
  const filas = origen.json.filas;
  for (const f of filas) {
    salida.push({ json: f });
    const m = /^(.*\\|vencido-)(\\d+)$/.exec(f.clave);
    const cobro = f.clave.split('|')[0];
    if (m && filas.some(g => g.etapa === 'solicitud' && g.clave.split('|')[0] === cobro)) {
      const n = Number(m[2]) + 1;
      salida.push({ json: Object.assign({}, f, { clave: m[1] + n, etapa: 'vencido-' + n }) });
    }
  }
}
return salida;
`;
const cols = ['clave', 'modo', 'solucion', 'venta', 'etapa', 'enviado_a', 'saldo'];
const schema = cols.map(c => ({ id: c, displayName: c, required: false, defaultMatch: false, display: true, type: c === 'saldo' ? 'number' : 'string', canBeUsedToMatch: true }));
const valores = cols.map(c => `${c}: expr('{{ $json.${c} }}')`).join(', ');

const ecosCode = `/* respond.io registra todo correo que sale de hola@ y, si no conoce al destinatario, crea un contacto «Prospecto».
 * Se manda a «REALTY - Correos del robot: no son prospectos» (realty-agente-whatsapp) el id de Gmail de cada envío para marcar ese contacto. */
const correos = $('Armar correos').all();
return $input.all().map((e, i) => {
  const o = correos[e.pairedItem ? e.pairedItem.item ?? i : i] || correos[i];
  return { json: { gmailId: e.json.id, para: o.json.para, motivo: 'solicitud de cobro de comisión ' + o.json.venta } };
}).filter((x) => x.json.gmailId && x.json.para);
`;
process.stdout.write(`import { workflow, node, trigger, expr } from '@n8n/workflow-sdk';

const diario = trigger({ type: 'n8n-nodes-base.scheduleTrigger', version: 1.2, config: { name: 'Cada mañana 9:15', position: [0, 0], parameters: { rule: { interval: [{ field: 'cronExpression', expression: '15 9 * * *' }] } } } });
const manual = trigger({ type: 'n8n-nodes-base.manualTrigger', version: 1, config: { name: 'Correr a mano', position: [0, 200], parameters: {} } });
const alGenerar = trigger({ type: 'n8n-nodes-base.executeWorkflowTrigger', version: 1.1, config: { name: 'Al generarse cobros', position: [0, 400], parameters: { inputSource: 'passthrough' } } });
${code('configuracion', 'Configuración', configuracion, 240, 0)}
${lista('traerVentas', 'Traer ventas con solicitud', '6a263e8c277b3ca4cbf8a345', '{{ JSON.stringify($json.filtroVentas) }}', 480)}
${code('ventas', 'Ventas con solicitud', ventas, 720, 0)}
${lista('traerCobros', 'Traer cobros por cobrar', '6b180924293ae90ce8af3573', "{{ JSON.stringify($('Configuración').first().json.filtroCobros) }}", 960)}
${code('porAvisar', 'Cobros por avisar', porAvisar, 1200, 0)}
const yaSeAviso = node({ type: 'n8n-nodes-base.dataTable', version: 1.1, config: { name: '¿Ya se avisó?', position: [1440, 0], parameters: { resource: 'row', operation: 'rowNotExists', dataTableId: { __rl: true, mode: 'id', value: 'SVhZm0QilfvPim5J' }, matchType: 'allConditions', filters: { conditions: [{ keyName: 'clave', keyValue: expr('{{ $json.clave }}') }, { keyName: 'modo', keyValue: expr('{{ $json.modo }}') }] } } } });
${lista('traerPropietarios', 'Traer propietarios', '6a263e4ddb13bc174293cb59', '{{ JSON.stringify({}) }}', 1680, 'executeOnce: true, ')}
${code('armar', 'Armar correos', correos, 1920, 0)}
const enviar = node({ type: 'n8n-nodes-base.gmail', version: 2.2, config: { name: 'Enviar correo', position: [2160, 0], credentials: { gmailOAuth2: { id: 'holaPodioGmail01', name: 'hola@podiocapital.com' } },
  parameters: { resource: 'message', operation: 'send', sendTo: expr("{{ [$json.para, $json.cc].filter(Boolean).join(', ') }}"), subject: expr('{{ $json.asunto }}'), emailType: 'html', message: expr('{{ $json.html }}'), options: { appendAttribution: false, replyTo: expr('{{ $json.responderA }}'), senderName: expr('{{ $json.remitente }}') } } } });
${code('enviados', 'Avisos enviados', enviados, 2400, 0)}
const bitacora = node({ type: 'n8n-nodes-base.dataTable', version: 1.1, config: { name: 'Registrar en bitácora', position: [2640, 0], parameters: { resource: 'row', operation: 'insert', dataTableId: { __rl: true, mode: 'id', value: 'SVhZm0QilfvPim5J' }, columns: { mappingMode: 'defineBelow', value: { ${valores} }, schema: ${JSON.stringify(schema)} } } } });

const ecos = node({ type: 'n8n-nodes-base.code', version: 2, config: { name: 'Correos para respond.io', position: [2400, 200], onError: 'continueRegularOutput', parameters: { mode: 'runOnceForAllItems', language: 'javaScript', jsCode: ${J(ecosCode)} } } });
const marcar = node({ type: 'n8n-nodes-base.executeWorkflow', version: 1.2, config: { name: 'Marcar en respond.io', position: [2640, 200], onError: 'continueRegularOutput',
  parameters: { workflowId: { __rl: true, mode: 'id', value: 'RFE8r2KFNJw4efQQ' }, workflowInputs: { mappingMode: 'defineBelow', value: {} }, mode: 'once', options: { waitForSubWorkflow: false } } } });
export default workflow('realty-comisiones-solicitudes', 'REALTY - Comisiones: solicitudes de cobro')
  .add(diario).to(configuracion)
  .add(manual).to(configuracion)
  .add(alGenerar).to(configuracion)
  .add(configuracion).to(traerVentas).to(ventas).to(traerCobros).to(porAvisar).to(yaSeAviso).to(traerPropietarios).to(armar).to(enviar).to(enviados).to(bitacora)
  .add(enviar).to(ecos).to(marcar);
`);
