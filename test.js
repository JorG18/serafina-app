// node test.js [fixture.json]  — fixture = valores crudos de la planilla, como los devuelve el Apps Script.
const assert = require('assert');
const { fromSheet, toSheet, T, costo, comision, rankingPruebas, producir, productosWeb } = require('./datos.js');
// Cuatro votos altos le ganan a un solo 5; salen todas; las sin votos van últimas aunque otra tenga menos de 3.
const fx = ['e', 'a', 'b', 'c', 'd'].map((cod) => ({ cod }));
const gente = [{ a: 5, b: 5, c: 3, d: 1 }, { a: 4 }, { a: 5 }, { a: 4 }];
assert.deepStrictEqual(rankingPruebas(fx, gente).map((x) => [x.f.cod, x.votos]), [['a', 4], ['b', 1], ['c', 1], ['d', 1], ['e', 0]]);
assert.strictEqual(rankingPruebas(fx, gente)[0].puntaje, 4);
// Producir: 5 sprays de 100 ml al 4% = 500 ml justos; la esencia se reparte por gotas.
const pr = producir([['Alcohol', 62.5], ['Agua', 37.5]], 4, 100, 5, [{ e: 'a', p: 3 }, { e: 'b', p: 1 }]);
assert.deepStrictEqual([pr.base, pr.esencias], [[['Alcohol', 300], ['Agua', 180]], [['a', 15], ['b', 5]]]);
assert.strictEqual(pr.base.concat(pr.esencias).reduce((s, x) => s + x[1], 0), pr.total);
// Con polisorbato el alcohol es % del total; esencia y polisorbato salen del agua: el total no cambia.
const ps = producir([['Alcohol', 50], ['Agua', 50]], 4, 100, 5, [{ e: 'a', p: 1 }], { nombre: 'Polisorbato', de: 'Agua', vol: 0.5 });
assert.deepStrictEqual(ps.base, [['Alcohol', 250], ['Agua', 220], ['Polisorbato', 10]]);
assert.strictEqual(ps.base.concat(ps.esencias).reduce((s, x) => s + x[1], 0), ps.total);
// El % de esencia del spray va y vuelve por la planilla; sin la fila, vale 3.
const aj = (rows) => fromSheet({ [T.aju]: [[], [], ...rows] });
assert.strictEqual(aj([]).ajustes.esenciaSpray, 3);
assert.strictEqual(aj([]).ajustes.polisorbatoSpray, 1);
const d4 = aj([['Esencia en los sprays', 0.045], ['Polisorbato por cada parte de esencia (sprays)', 2.5]]);
assert.strictEqual(d4.ajustes.esenciaSpray, 4.5);
assert.strictEqual(d4.ajustes.polisorbatoSpray, 2.5);
assert.deepStrictEqual(toSheet(d4).find((w) => w.tab === T.aju).rows.slice(-3), [['Esencia en los sprays', 0.045], ['Polisorbato por cada parte de esencia (sprays)', 2.5], ['Alcohol en los sprays', 0.5]]);
assert.strictEqual(aj([]).ajustes.alcoholSpray, 50);
assert.strictEqual(aj([['Alcohol en los sprays', 0.6]]).ajustes.alcoholSpray, 60);
// Feria: precios de la web con 15% hasta el 31/12 (tarjetas de regalo sin descuento) y de lista desde el 1/1; ids sin repetir.
const web = (f) => productosWeb(f).flatMap((c) => c.productos), precioWeb = (f, n) => web(f).find((x) => x.nombre === n).precio;
const dic = new Date(2026, 11, 31, 23, 59), ene = new Date(2027, 0, 1);
assert.deepStrictEqual(['Canelón · Vela 100 g', 'Piel de Seda · Vela de masaje', 'Una vela · Tarjeta de regalo'].map((n) => [precioWeb(dic, n), precioWeb(ene, n)]), [[18700, 22000], [21250, 25000], [35000, 35000]]);
assert.strictEqual(new Set(web(dic).map((x) => x.id)).size, 42);
if (!process.argv[2] && !require('fs').existsSync('fixture.json')) { console.log('ok (sin fixture: solo cálculos)'); process.exit(0); }
const sheet = require(require('path').resolve(process.argv[2] || 'fixture.json'));
globalThis.db = fromSheet(sheet);
const p = (n) => db.productos.find((x) => x.nombre === n);

assert.strictEqual(db.insumos.length, sheet[T.ins].slice(2).filter((r) => r[0]).length);
assert.strictEqual(db.ajustes.hora, 10000);
assert.strictEqual(db.ajustes.comision, 6.4);
assert.deepStrictEqual(db.ajustes.mayorista, [{ desde: 6, pct: 20 }, { desde: 12, pct: 25 }, { desde: 24, pct: 30 }]);
assert.strictEqual(db.ajustes.transferencia, 10);
// costo por vela igual a la columna auxiliar de la planilla
for (const r of sheet[T.vel].slice(2)) if (r[1] === 'Vela' && typeof r[12] === 'number' && !costo(p(r[0])).faltan.length)
  assert(Math.abs(costo(p(r[0])).valor - r[12]) < 0.01, r[0]);
assert.deepStrictEqual(costo(p('Fuego Sagrado')).faltan, ['Copa de cristal', 'Ojo de tigre']);
assert.strictEqual(p('Kit Spa').velas.length, 3);
// "te queda después de comisiones" igual a la planilla (incluye cuotas)
for (const r of sheet[T.vel].slice(2)) if (r[4]) assert(Math.abs(r[4] - comision(r[4], 'tarjeta') - r[7]) < 0.01, r[0]);
assert.strictEqual(comision(30000, 'transfer'), 0);

// ida y vuelta: escribir y volver a leer da lo mismo
const w = Object.fromEntries(toSheet(db).map((x) => [x.tab, x]));
const back = {};
for (const [tab, x] of Object.entries(w)) back[tab] = x.start === 'A3' ? [[], [], ...x.rows] : x.rows;
db.cotizaciones = [{ num: 1, fecha: '2026-10-12T15:00:00.000Z', cliente: 'Prueba', doc: '20123456789', pago: 'tarjeta', estado: 'vendida', total: 1000, ganancia: 500, items: [] }];
back[T.cot] = Object.fromEntries(toSheet(db).map((x) => [x.tab, x]))[T.cot].rows;
const db2 = fromSheet(back);
assert.deepStrictEqual(db2.insumos.map((i) => [i.nombre, i.cantidad, i.pague]), db.insumos.map((i) => [i.nombre, i.cantidad, i.pague]));
assert.deepStrictEqual(db2.productos, db.productos);
assert.deepStrictEqual(db2.ajustes, db.ajustes);
assert.deepStrictEqual(db2.cotizaciones, db.cotizaciones);
console.log('ok:', db.insumos.length, 'insumos,', db.productos.length, 'productos');
