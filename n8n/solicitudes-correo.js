/* Solicitudes de cobro de comisión (Podio Realty). Funciones puras que usa el flujo de n8n
 * «REALTY - Comisiones: solicitudes de cobro»; se prueban con `node n8n/solicitudes-correo.test.js`.
 *
 * Reglas:
 * - Sólo ventas con la palomita «Enviar solicitudes de cobro», no canceladas, y cobros «Por Cobrar» con saldo.
 * - Fecha del cobro: la suya; si el de escrituración no tiene, la Fecha de Escritura de la Venta; sin fecha no se avisa.
 * - Avisos: 7 días antes («previo»), la solicitud al llegar la fecha («solicitud», una sola vez) y un recordatorio
 *   por semana mientras siga sin cobrarse («vencido-N»).
 * - Un correo por venta, al propietario, con todos sus cobros por avisar.
 */
function cobrosPorAvisar(ventas, cobros, C, hoy, diasAntes) {
  const dia = v => { if (!v) return ''; const d = typeof v === 'object' ? (v.date || '') : v; return String(d || '').slice(0, 10); };
  const num = v => { if (Array.isArray(v)) v = v[0]; if (v && typeof v === 'object') v = v.value; const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
  const sel = v => (v && typeof v === 'object') ? String(v.value || '') : String(v || '');
  const ids = v => [].concat(v || []).flat(Infinity).map(x => (x && typeof x === 'object') ? x.id : x).filter(Boolean);
  const nDia = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const porId = {}; for (const v of ventas || []) porId[v.id] = v;
  const out = [];
  for (const c of cobros || []) {
    const ventaId = ids(c[C.cVenta])[0];
    const v = porId[ventaId];
    if (!v || v[C.enviar] !== true) continue;
    if (sel(v[C.status]) === C.CANCELADA) continue;
    if (sel(c[C.cForma]) !== C.POR_COBRAR) continue;
    const concepto = sel(c[C.cConcepto]);
    const fecha = dia(c[C.cFecha]) || (concepto === C.ESCRITURA ? dia(v[C.fEscritura]) : '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) continue;
    const comision = r2(num(c[C.cComision])), iva = r2(num(c[C.cIva])), cobrado = r2(num(c[C.cCobrado]));
    const total = r2(comision + iva), saldo = r2(total - cobrado);
    if (saldo <= 0) continue;
    const dias = nDia(fecha) - nDia(hoy);
    if (dias > diasAntes) continue;
    const base = { cobroId: c.id, ventaId, concepto, fecha, comision, iva, total, cobrado, saldo, dias };
    if (dias > 0) out.push(Object.assign({ clave: [c.id, fecha, 'previo'].join('|'), etapa: 'previo' }, base));
    else {
      /* Dos candidatos: la solicitud (una sola vez por cobro) y el recordatorio de la semana. La bitácora decide cuál sale. */
      out.push(Object.assign({ clave: [c.id, 'solicitud'].join('|'), etapa: 'solicitud' }, base));
      const semana = Math.floor(-dias / 7);
      if (semana >= 1) out.push(Object.assign({ clave: [c.id, fecha, 'vencido-' + semana].join('|'), etapa: 'vencido-' + semana }, base));
    }
  }
  return out;
}

function armarCorreos(pendientes, ventas, propietarios, C, cfg) {
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const fechaLarga = iso => { const [y, m, d] = iso.slice(0, 10).split('-').map(Number); return d + ' de ' + MESES[m - 1] + ' de ' + y; };
  const dinero = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const num = v => { const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
  const dia = v => { if (!v) return ''; const d = typeof v === 'object' ? (v.date || '') : v; return String(d || '').slice(0, 10); };
  const ids = v => [].concat(v || []).flat(Infinity).map(x => (x && typeof x === 'object') ? x.id : x).filter(Boolean);
  const listar = a => a.length <= 1 ? (a[0] || '') : a.slice(0, -1).join(', ') + ' y ' + a[a.length - 1];

  /* Identidad de Podio Realty: la misma del correo de confirmación de oferta. */
  const NAVY = '#1e2d3d', GOLD = '#b8976a', CREAM = '#faf9f7', LINEA = '#ddd9d3', TEXTO = '#1a1a1a', MEDIO = '#4a4a4a', SUAVE = '#8a8a8a';
  const SERIF = "'Cormorant Garamond',Georgia,'Times New Roman',serif", SANS = "'Jost','Helvetica Neue',Helvetica,Arial,sans-serif";
  const CONCEPTOS = { firma: 'Firma del contrato (50 %)', escritura: 'Escrituración (50 %)', otro: 'Comisión' };

  const TEXTOS = {
    previo: { etiqueta: 'Próximo pago de comisión', asunto: p => 'Próximo pago de comisión · ' + p,
      cuerpo: (x) => 'Le escribimos para recordarle que el próximo <strong style="font-weight:500;">' + x.fecha + '</strong> corresponde el siguiente pago de la comisión por la venta de su propiedad.' },
    solicitud: { etiqueta: 'Solicitud de pago de comisión', asunto: p => 'Solicitud de pago de comisión · ' + p,
      cuerpo: (x) => 'Con motivo de ' + x.motivo + ', le compartimos la solicitud de pago de la comisión correspondiente a la venta de su propiedad.' },
    vencido: { etiqueta: 'Comisión pendiente de pago', asunto: p => 'Comisión pendiente de pago · ' + p,
      cuerpo: () => 'De acuerdo con nuestros registros, el siguiente pago de la comisión por la venta de su propiedad se encuentra <strong style="font-weight:500;">pendiente</strong>.' },
  };

  const ventaPorId = {}; for (const v of ventas || []) ventaPorId[v.id] = v;
  const propPorId = {}; for (const p of propietarios || []) propPorId[p.id] = p;

  /* Por cobro queda un solo aviso: la solicitud si nunca se mandó; si no, el recordatorio de la semana. */
  const porCobro = {};
  for (const p of pendientes || []) (porCobro[p.cobroId] = porCobro[p.cobroId] || []).push(p);
  const porVenta = {};
  for (const lista of Object.values(porCobro)) {
    const elegido = lista.find(x => x.etapa === 'solicitud') || lista[0];
    const tipo = elegido.etapa === 'previo' ? 'previo' : (elegido.etapa === 'solicitud' ? 'solicitud' : 'vencido');
    (porVenta[elegido.ventaId] = porVenta[elegido.ventaId] || []).push(Object.assign({}, elegido, { tipo, claves: lista.map(x => ({ clave: x.clave, etapa: x.etapa })) }));
  }

  const PESO = { previo: 0, solicitud: 1, vencido: 2 };
  const salida = [];
  for (const [ventaId, lista] of Object.entries(porVenta)) {
    const v = ventaPorId[ventaId]; if (!v) continue;
    lista.sort((a, b) => a.fecha.localeCompare(b.fecha));
    const titulo = String(v.title || '');
    const folio = titulo.split(' / ')[0].trim();
    const resto = titulo.split(' / ').slice(1).join(' / ');
    const propiedad = resto.split(' /')[0].replace(/^PROP-?\d+\s*-\s*/, '').replace(/;/g, ',').trim() || folio;
    const duenos = ids(v[C.propietario]).map(id => propPorId[id]).filter(Boolean);
    const nombres = duenos.map(d => String(d.title || '').trim()).filter(Boolean);
    const correos = [...new Set(duenos.flatMap(d => [].concat(d[C.pEmail] || [])).map(e => String(e || '').trim().toLowerCase()).filter(e => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)))];
    const tipo = lista.reduce((t, p) => PESO[p.tipo] > PESO[t] ? p.tipo : t, 'previo');
    const t = TEXTOS[tipo];
    const saludo = nombres.length > 1 ? 'Estimados ' + listar(nombres) : 'Estimado(a) ' + (nombres[0] || 'propietario');
    const primero = lista[0];
    const fContrato = dia(v[C.fContrato]);
    const motivo = primero.concepto === 'escritura' ? 'la escrituración de la operación'
      : 'la firma del contrato de promesa de compraventa' + (fContrato ? ', celebrada el ' + fechaLarga(fContrato) : '');
    const totalSaldo = lista.reduce((s, p) => s + p.saldo, 0);
    const hayIva = lista.some(p => p.iva > 0), hayAbonos = lista.some(p => p.cobrado > 0);
    const precio = num(v[C.precio]), pct = num(v[C.porcentaje]), comTotal = num(v[C.comisionACobrar]);

    const th = (x, al) => '<th align="' + (al || 'left') + '" style="padding:10px 0;font:500 10px ' + SANS + ';letter-spacing:1.5px;text-transform:uppercase;color:' + SUAVE + ';border-bottom:1px solid ' + LINEA + ';">' + x + '</th>';
    const td = (x, al, b) => '<td align="' + (al || 'left') + '" style="padding:13px 0;font:' + (b ? 500 : 300) + ' 14px ' + SANS + ';color:' + TEXTO + ';border-bottom:1px solid ' + LINEA + ';">' + x + '</td>';
    const filas = lista.map(p => '<tr>' + td(CONCEPTOS[p.concepto] || 'Comisión') + td(fechaLarga(p.fecha))
      + (hayIva ? td(dinero(p.comision), 'right') + td(dinero(p.iva), 'right') : '')
      + (hayAbonos ? td(dinero(p.cobrado), 'right') : '') + td(dinero(p.saldo), 'right', true) + '</tr>').join('');
    const dato = (k, x) => '<tr><td style="padding:6px 0;font:300 13px ' + SANS + ';color:' + SUAVE + ';">' + k + '</td><td align="right" style="padding:6px 0;font:400 13px ' + SANS + ';color:' + TEXTO + ';">' + x + '</td></tr>';
    const datos = (precio > 0 ? dato('Precio de venta', dinero(precio)) : '')
      + (pct > 0 ? dato('Comisión pactada', pct + ' %' + (hayIva ? ' más IVA' : '')) : '')
      + (comTotal > 0 ? dato('Comisión total', dinero(comTotal)) : '');
    const p = (x, m) => '<p style="margin:' + (m || '0 0 14px') + ';font:300 14px/1.7 ' + SANS + ';color:' + MEDIO + ';">' + x + '</p>';

    const html = '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>'
      + '<body style="margin:0;padding:0;background:' + CREAM + ';"><div style="background:' + CREAM + ';padding:28px 16px;font-family:' + SANS + ';">'
      + '<table role="presentation" cellpadding="0" cellspacing="0" align="center" style="width:100%;max-width:600px;margin:0 auto;border-collapse:collapse;background:#ffffff;border:1px solid ' + LINEA + ';">'
      + '<tr><td style="background:' + NAVY + ';padding:30px 34px;">'
      + '<div style="font:500 10px ' + SANS + ';letter-spacing:4px;text-transform:uppercase;color:' + GOLD + ';padding-bottom:10px;">Podio Realty</div>'
      + '<div style="font:300 30px/1.15 ' + SERIF + ';color:#ffffff;">' + t.etiqueta + '</div>'
      + '<div style="font:300 12px ' + SANS + ';letter-spacing:1px;color:rgba(255,255,255,0.6);padding-top:8px;">' + esc(propiedad) + '</div>'
      + '</td></tr>'
      + '<tr><td style="padding:32px 34px 34px;">'
      + '<p style="margin:0 0 14px;font:300 15px ' + SANS + ';color:' + TEXTO + ';">' + esc(saludo) + ':</p>'
      + p(t.cuerpo({ fecha: fechaLarga(primero.fecha), motivo }), '0')
      + '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:26px 0 0;"><tr>'
      + '<td width="3" style="background:' + GOLD + ';"></td><td style="background:' + CREAM + ';padding:18px 22px;">'
      + '<div style="font:500 10px ' + SANS + ';letter-spacing:1.5px;text-transform:uppercase;color:' + SUAVE + ';">Importe a pagar</div>'
      + '<div style="font:300 32px ' + SERIF + ';color:' + NAVY + ';padding-top:4px;">' + dinero(totalSaldo) + ' <span style="font:400 12px ' + SANS + ';color:' + SUAVE + ';">MXN</span></div>'
      + '</td></tr></table>'
      + '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:22px 0 0;">'
      + '<tr>' + th('Concepto') + th('Fecha') + (hayIva ? th('Comisión', 'right') + th('IVA', 'right') : '') + (hayAbonos ? th('Pagado', 'right') : '') + th('Importe', 'right') + '</tr>' + filas + '</table>'
      + (datos ? '<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;margin:18px 0 0;">' + datos + '</table>' : '')
      + p('Para realizar el pago, responda a este correo y con gusto le compartimos los datos bancarios' + (hayIva ? ' y su factura' : '') + '.', '26px 0 14px')
      + p('Si ya lo realizó, le agradeceremos compartirnos el comprobante por este mismo medio.', '0')
      + '<p style="margin:26px 0 0;font:300 14px ' + SANS + ';color:' + MEDIO + ';">Atentamente,<br><span style="font-family:' + SERIF + ';font-size:19px;color:' + NAVY + ';">Podio Realty</span><br>'
      + '<a href="mailto:' + cfg.RESPONDER_A + '" style="color:' + GOLD + ';text-decoration:none;font-size:13px;">' + cfg.RESPONDER_A + '</a></p>'
      + '</td></tr>'
      + '<tr><td style="background:' + CREAM + ';border-top:1px solid ' + LINEA + ';padding:16px 34px;text-align:center;font:400 10px ' + SANS + ';letter-spacing:1.5px;text-transform:uppercase;color:' + SUAVE + ';">Podio Realty &nbsp;·&nbsp; Ciudad de México</td></tr>'
      + '</table></div></body></html>';

    const asunto = t.asunto(propiedad);
    let para, cc, tituloCorreo = asunto;
    if (cfg.MODO !== 'real') {
      para = cfg.PRUEBA_PARA; cc = '';
      tituloCorreo = '[PRUEBA · iría a: ' + (correos.join(', ') || 'SIN EMAIL') + '] ' + asunto;
    } else if (correos.length) { para = correos.join(', '); cc = cfg.COPIA.join(', '); }
    else { para = cfg.COPIA.join(', '); cc = ''; tituloCorreo = '[NO ENVIADO: falta email del propietario] ' + asunto; }
    salida.push({ para, cc, asunto: tituloCorreo, html, responderA: cfg.RESPONDER_A, remitente: cfg.REMITENTE, venta: folio, tipo,
      destinatariosReales: correos.join(', '), saldo: totalSaldo,
      filas: lista.flatMap(x => x.claves.map(k => ({ clave: k.clave, modo: cfg.MODO, solucion: cfg.SOLUCION, venta: folio, etapa: k.etapa, enviado_a: para, saldo: x.saldo }))) });
  }
  return salida;
}
if (typeof module !== 'undefined') module.exports = { cobrosPorAvisar, armarCorreos };
