const assert = require('assert');
const { planCobros } = require('./cobros-plan.js');
const C = { status: 'st', comision: 'com', iva: 'iva', fContrato: 'fc', fEscritura: 'fe', enviar: 'env',
  cVenta: 'cv', cConcepto: 'cc', cFecha: 'cf', cComision: 'cm', cIva: 'ci', cCobrado: 'cb', cForma: 'cfo',
  FIRMA: 'firma', ESCRITURA: 'escritura', POR_COBRAR: 'por_cobrar', ACTIVOS: ['F', 'E'], ESCRITURADO: 'E' };
const hoy = '2026-12-08';
let n = 0; const t = (nombre, f) => { f(); n++; console.log('✔', nombre); };

t('venta firmada sin cobros: crea dos mitades sin IVA', () => {
  const [r] = planCobros([{ id: 'v1', title: 'VTA239 / X', st: { value: 'F' }, com: '102400', fc: { date: '2026-10-03T00:00:00Z' }, fe: { date: '2027-03-18T00:00:00Z' } }], [], C, hoy);
  assert.strictEqual(r.crear.length, 2);
  assert.deepStrictEqual(r.crear.map(x => x.total), [51200, 51200]);
  assert.deepStrictEqual(r.crear.map(x => x.fecha), ['2026-10-03', '2027-03-18']);
  assert.strictEqual(r.registros[0].ci, 0); assert.strictEqual(r.prenderEnvio, true);
  assert.deepStrictEqual(r.registros[0].cv, ['v1']);
});
t('con IVA: 16 % aparte en cada cobro', () => {
  const [r] = planCobros([{ id: 'v1', title: 'VTA1', st: 'F', com: 100000, iva: true, fc: '2026-12-01' }], [], C, hoy);
  assert.deepStrictEqual(r.crear.map(x => [x.comision, x.iva, x.total]), [[50000, 8000, 58000], [50000, 8000, 58000]]);
  assert.strictEqual(r.crear[1].fecha, ''); assert.ok(!('cf' in r.registros[1]));
});
t('centavos: las dos mitades suman la comisión', () => {
  const [r] = planCobros([{ id: 'v1', title: 'VTA1', st: 'F', com: 80500.01 }], [], C, hoy);
  assert.strictEqual(Math.round((r.crear[0].comision + r.crear[1].comision) * 100), 8050001);
  assert.strictEqual(r.crear[0].fecha, hoy);
});
t('idempotente: no duplica conceptos existentes', () => {
  const cobros = [{ id: 'c1', cv: ['v1'], cc: 'firma', cm: 50, ci: 0 }, { id: 'c2', cv: ['v1'], cc: { value: 'escritura' }, cm: 50, ci: 0 }];
  const [r] = planCobros([{ id: 'v1', title: 'VTA1', st: 'F', com: 100 }], cobros, C, hoy);
  assert.strictEqual(r.crear.length, 0); assert.strictEqual(r.comentario, ''); assert.strictEqual(r.prenderEnvio, false);
});
t('falta uno solo: crea sólo ése', () => {
  const [r] = planCobros([{ id: 'v1', title: 'VTA1', st: 'F', com: 100 }], [{ id: 'c1', cv: ['v1'], cc: 'firma', cm: 50 }], C, hoy);
  assert.deepStrictEqual(r.crear.map(x => x.concepto), ['50 % a la escrituración']);
});
t('sin porcentaje: no crea y lo dice', () => {
  const [r] = planCobros([{ id: 'v1', title: 'VTA1', st: 'F', com: 0 }], [], C, hoy);
  assert.strictEqual(r.crear.length, 0); assert.ok(/Porcentaje/.test(r.comentario));
});
t('venta en otra etapa: se omite sin comentario', () => {
  const [r] = planCobros([{ id: 'v1', title: 'VTA1', st: 'X', com: 100 }], [], C, hoy);
  assert.ok(r.omitida); assert.strictEqual(r.comentario, ''); assert.strictEqual(r.registros.length, 0);
});
t('llega la fecha de escritura: se la pone al cobro pendiente', () => {
  const cobros = [{ id: 'c1', cv: ['v1'], cc: 'firma', cm: 50 }, { id: 'c2', cv: ['v1'], cc: 'escritura', cm: 50, cb: 0 }];
  const [r] = planCobros([{ id: 'v1', title: 'VTA1', st: 'F', com: 100, fe: '2027-01-15' }], cobros, C, hoy);
  assert.deepStrictEqual(r.cambios.map(x => [x.cobro, x.fecha]), [['c2', '2027-01-15']]);
});
t('escriturado sin fecha: usa hoy; ya cobrado no se toca', () => {
  const base = { id: 'v1', title: 'VTA1', st: 'E', com: 100 };
  let [r] = planCobros([base], [{ id: 'c1', cv: ['v1'], cc: 'firma', cm: 50 }, { id: 'c2', cv: ['v1'], cc: 'escritura', cm: 50 }], C, hoy);
  assert.strictEqual(r.cambios[0].fecha, hoy);
  [r] = planCobros([base], [{ id: 'c1', cv: ['v1'], cc: 'firma', cm: 50 }, { id: 'c2', cv: ['v1'], cc: 'escritura', cm: 50, cb: 50 }], C, hoy);
  assert.strictEqual(r.cambios.length, 0);
  [r] = planCobros([base], [{ id: 'c1', cv: ['v1'], cc: 'firma', cm: 50 }, { id: 'c2', cv: ['v1'], cc: 'escritura', cm: 50, cf: '2026-12-01' }], C, hoy);
  assert.strictEqual(r.cambios.length, 0, 'con fecha puesta a mano y sin fecha de escritura no se pisa');
});
t('cambió la comisión después: avisa, no modifica', () => {
  const cobros = [{ id: 'c1', cv: ['v1'], cc: 'firma', cm: 50, ci: 0 }, { id: 'c2', cv: ['v1'], cc: 'escritura', cm: 50, ci: 0 }];
  const [r] = planCobros([{ id: 'v1', title: 'VTA1', st: 'F', com: 100, iva: true }], cobros, C, hoy);
  assert.ok(/Ojo/.test(r.comentario)); assert.strictEqual(r.registros.length, 0);
});
console.log(n + ' pruebas ✔');
