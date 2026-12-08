const assert = require('assert');
const { cobrosPorAvisar, armarCorreos } = require('./solicitudes-correo.js');
const C = { enviar: 'env', status: 'st', CANCELADA: 'X', cVenta: 'cv', cConcepto: 'cc', cFecha: 'cf', cComision: 'cm', cIva: 'ci', cCobrado: 'cb', cForma: 'fo',
  POR_COBRAR: 'por_cobrar', ESCRITURA: 'escritura', fEscritura: 'fe', fContrato: 'fc', propietario: 'pr', pEmail: 'em', precio: 'px', porcentaje: 'pc', comisionACobrar: 'ct' };
const cfg = { MODO: 'prueba', PRUEBA_PARA: 'g@x.com', COPIA: ['g@x.com', 'm@x.com'], RESPONDER_A: 'hola@x.com', REMITENTE: 'Podio Realty', SOLUCION: 'realty-comisiones' };
const venta = (o) => Object.assign({ id: 'v1', title: 'VTA1 / PROP-001 - Calle 1, Depto 2 /Ana Pérez', env: true, st: { value: 'A' }, fe: { date: null }, fc: { date: '2026-10-03T00:00:00Z' }, pr: [[['p1']]], px: '1000000', pc: '4', ct: '40000' }, o);
const cobro = (o) => Object.assign({ id: 'c1', cv: ['v1'], cc: 'firma', cf: { date: '2026-10-03T00:00:00Z' }, cm: '20000', ci: '0', cb: '0', fo: 'por_cobrar' }, o);
const HOY = '2026-12-08';
let n = 0; const t = (name, f) => { f(); n++; };

t('vencido: solicitud + recordatorio de la semana', () => {
  const r = cobrosPorAvisar([venta()], [cobro()], C, HOY, 7);
  assert.deepStrictEqual(r.map(x => x.etapa), ['solicitud', 'vencido-9']);
  assert.strictEqual(r[0].saldo, 20000);
});
t('palomita apagada, cancelada o pagado: nada', () => {
  assert.strictEqual(cobrosPorAvisar([venta({ env: false })], [cobro()], C, HOY, 7).length, 0);
  assert.strictEqual(cobrosPorAvisar([venta({ st: { value: 'X' } })], [cobro()], C, HOY, 7).length, 0);
  assert.strictEqual(cobrosPorAvisar([venta()], [cobro({ cb: '20000' })], C, HOY, 7).length, 0);
  assert.strictEqual(cobrosPorAvisar([venta()], [cobro({ fo: 'spei' })], C, HOY, 7).length, 0);
});
t('escrituración sin fecha no se avisa; toma la de la venta; lejos no se avisa', () => {
  const esc = cobro({ id: 'c2', cc: 'escritura', cf: { date: null } });
  assert.strictEqual(cobrosPorAvisar([venta()], [esc], C, HOY, 7).length, 0);
  const r = cobrosPorAvisar([venta({ fe: { date: '2026-12-12T00:00:00Z' } })], [esc], C, HOY, 7);
  assert.deepStrictEqual(r.map(x => x.etapa), ['previo']);
  assert.strictEqual(cobrosPorAvisar([venta({ fe: { date: '2027-03-18T00:00:00Z' } })], [esc], C, HOY, 7).length, 0);
});
t('el día: sólo solicitud', () => {
  assert.deepStrictEqual(cobrosPorAvisar([venta()], [cobro({ cf: { date: '2026-12-08' } })], C, HOY, 7).map(x => x.etapa), ['solicitud']);
});
t('correo de prueba: solicitud, a Gustavo, registra ambas claves', () => {
  const pend = cobrosPorAvisar([venta()], [cobro()], C, HOY, 7);
  const r = armarCorreos(pend, [venta()], [{ id: 'p1', title: 'Juan Dueño', em: ['juan@d.com'] }], C, cfg);
  assert.strictEqual(r.length, 1);
  assert.strictEqual(r[0].para, 'g@x.com');
  assert.ok(r[0].asunto.startsWith('[PRUEBA · iría a: juan@d.com] Solicitud de pago de comisión · Calle 1, Depto 2'));
  assert.strictEqual(r[0].filas.length, 2);
  assert.ok(r[0].html.includes('Estimado(a) Juan Dueño') && r[0].html.includes('$20,000.00') && r[0].html.includes('3 de octubre de 2026'));
  assert.ok(!r[0].html.includes('IVA'));
});
t('ya se mandó la solicitud: sale recordatorio', () => {
  const pend = cobrosPorAvisar([venta()], [cobro()], C, HOY, 7).filter(x => x.etapa !== 'solicitud');
  const r = armarCorreos(pend, [venta()], [{ id: 'p1', title: 'Juan Dueño', em: ['juan@d.com'] }], C, Object.assign({}, cfg, { MODO: 'real' }));
  assert.strictEqual(r[0].tipo, 'vencido');
  assert.strictEqual(r[0].para, 'juan@d.com'); assert.strictEqual(r[0].cc, 'g@x.com, m@x.com');
});
t('con IVA y sin email del propietario', () => {
  const pend = cobrosPorAvisar([venta()], [cobro({ ci: '3200' })], C, HOY, 7);
  const r = armarCorreos(pend, [venta()], [{ id: 'p1', title: 'Juan Dueño', em: [] }], C, Object.assign({}, cfg, { MODO: 'real' }));
  assert.ok(r[0].asunto.startsWith('[NO ENVIADO: falta email del propietario]'));
  assert.ok(r[0].html.includes('IVA') && r[0].html.includes('$23,200.00'));
});
console.log(n + ' pruebas OK');
