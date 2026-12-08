/* Plan de cobros de comisión (Podio Realty). Función pura: recibe las ventas y sus cobros existentes y devuelve,
 * por venta, qué cobros crear, qué fechas poner y qué comentario dejar. La usa el flujo de n8n
 * «REALTY - Comisiones: generar cobros» (nodo «Plan de cobros») y se prueba con `node n8n/cobros-plan.test.js`.
 *
 * Reglas (decididas con Gustavo, 8-dic-2026):
 * - Al pasar la Venta a «03 Contrato firmado» se crean dos cobros: 50 % a la firma del contrato y 50 % a la escrituración.
 * - Sin IVA, salvo que la Venta tenga prendido «Comisión más IVA»: entonces cada cobro lleva 16 % de IVA aparte.
 * - Fecha del cobro de firma: la Fecha de Contrato (o hoy si está vacía). Fecha del de escrituración: la Fecha de
 *   Escritura; si todavía no existe, queda vacía y se llena sola cuando se capture (o al pasar a «04 Escriturado»).
 * - Idempotente: nunca crea un cobro de un concepto que la venta ya tenga, ni modifica montos de cobros existentes.
 * - Si falta el Porcentaje de Comisión o el Precio no crea nada y lo dice en un comentario en la Venta.
 */
function planCobros(ventas, cobros, C, hoy) {
  const dia = v => { if (!v) return ''; const d = typeof v === 'object' ? (v.date || '') : v; return String(d || '').slice(0, 10); };
  const num = v => { if (Array.isArray(v)) v = v[0]; if (v && typeof v === 'object') v = v.value; const n = Number(String(v == null ? '' : v).replace(/[^0-9.\-]/g, '')); return isFinite(n) ? n : 0; };
  const r2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
  const verdad = v => v === true || v === 'true' || v === 'Yes';
  const sel = v => (v && typeof v === 'object') ? String(v.value || '') : String(v || '');
  const ids = v => [].concat(v || []).map(x => (x && typeof x === 'object') ? x.id : x).filter(Boolean);
  const fechaSS = f => ({ date: f + 'T00:00:00Z', include_time: false });
  const dinero = n => '$' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const porVenta = {};
  for (const c of cobros || []) for (const v of ids(c[C.cVenta])) (porVenta[v] = porVenta[v] || []).push(c);

  const out = [];
  for (const v of ventas || []) {
    const folio = String(v.title || '').split(' / ')[0].trim();
    const status = sel(v[C.status]);
    const comision = r2(num(v[C.comision]));
    const conIva = verdad(v[C.iva]);
    const fContrato = dia(v[C.fContrato]), fEscritura = dia(v[C.fEscritura]);
    const existentes = porVenta[v.id] || [];
    const res = { venta: v.id, folio, titulo: v.title || '', status, comision, conIva, existentes: existentes.length,
      crear: [], registros: [], cambios: [], prenderEnvio: false, problema: '', comentario: '', omitida: '' };

    if (C.ACTIVOS.indexOf(status) === -1) { res.omitida = 'La venta no está en «03 Contrato firmado» ni «04 Escriturado».'; out.push(res); continue; }
    if (!(comision > 0)) {
      res.problema = 'Falta capturar el Porcentaje de Comisión (o el Precio de Venta) en la pestaña «Cobranza al cliente».';
      res.comentario = 'Automatización (cobros de comisión): no se generaron los cobros de esta venta. ' + res.problema + ' Al capturarlo, los cobros se generan solos.';
      out.push(res); continue;
    }
    const mitad = r2(comision / 2), resto = r2(comision - mitad);
    const tiene = k => existentes.some(c => sel(c[C.cConcepto]) === k);
    const nuevo = (concepto, etiqueta, monto, fecha) => {
      const iva = conIva ? r2(monto * 0.16) : 0;
      res.crear.push({ concepto: etiqueta, fecha: fecha || '', comision: monto, iva, total: r2(monto + iva) });
      const r = { [C.cVenta]: [v.id], [C.cConcepto]: concepto, [C.cComision]: monto, [C.cIva]: iva, [C.cCobrado]: 0, [C.cForma]: C.POR_COBRAR };
      if (fecha) r[C.cFecha] = fechaSS(fecha);
      res.registros.push(r);
    };
    if (!tiene(C.FIRMA)) nuevo(C.FIRMA, '50 % a la firma del contrato', mitad, fContrato || hoy);
    const fEsc = fEscritura || (status === C.ESCRITURADO ? hoy : '');
    if (!tiene(C.ESCRITURA)) nuevo(C.ESCRITURA, '50 % a la escrituración', resto, fEsc);
    else if (fEsc) {
      /* El cobro de escrituración ya existe: si no tiene fecha (o cambió la fecha de escritura y sigue sin cobrarse), se actualiza. */
      for (const c of existentes) {
        if (sel(c[C.cConcepto]) !== C.ESCRITURA) continue;
        if (num(c[C.cCobrado]) > 0) continue;
        const actual = dia(c[C.cFecha]);
        if (actual !== fEsc && (!actual || fEscritura)) res.cambios.push({ cobro: c.id, fecha: fEsc, campos: { [C.cFecha]: fechaSS(fEsc) } });
      }
    }
    res.prenderEnvio = res.crear.length > 0 && !verdad(v[C.enviar]);
    /* Aviso si lo registrado ya no cuadra con la comisión (cambió el porcentaje, el precio o el IVA después de crear los cobros). */
    let aviso = '';
    if (!res.crear.length && existentes.length) {
      const esperado = r2(comision * (conIva ? 1.16 : 1));
      const registrado = r2(existentes.reduce((s, c) => s + num(c[C.cComision]) + num(c[C.cIva]), 0));
      if (Math.abs(esperado - registrado) > 1) aviso = ' Ojo: los cobros registrados suman ' + dinero(registrado) + ' y la comisión a cobrar es ' + dinero(esperado) + '; los cobros no se modifican solos, ajústalos a mano.';
    }
    const partes = [];
    if (res.crear.length) partes.push('se crearon ' + res.crear.length + ' cobro(s) «Por Cobrar»: ' + res.crear.map(x => x.concepto + ' ' + dinero(x.total) + (x.iva ? ' (IVA incluido)' : '') + (x.fecha ? ' con fecha ' + x.fecha : ' sin fecha todavía')).join('; '));
    if (res.cambios.length) partes.push('se puso la fecha ' + res.cambios[0].fecha + ' al cobro de escrituración');
    if (partes.length || aviso) res.comentario = 'Automatización (cobros de comisión): ' + (partes.length ? partes.join('; ') + '.' : 'sin cambios.') + aviso;
    out.push(res);
  }
  return out;
}
if (typeof module !== 'undefined') module.exports = { planCobros };
