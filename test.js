// node test.js [fixture.json]  — fixture = valores crudos de la planilla, como los devuelve el Apps Script.
const assert = require('assert');
const { fromSheet, toSheet, T, costo, comision, rankingPruebas, producir, conCeraAlta, productosWeb, catalogo, congelar, columnas } = require('./datos.js');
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
// Cera de alto punto de fusión: % de la base, sale de la soja; esencia, coco y total no cambian. En 0 no aparece.
const soja = [['Cera de soja', 78], ['Aceite de coco', 22]];
assert.deepStrictEqual(conCeraAlta(soja, 0), soja);
assert.deepStrictEqual(conCeraAlta(soja, 10), [['Cera de soja', 68], ['Cera de alto punto de fusión', 10], ['Aceite de coco', 22]]);
const pc = producir(conCeraAlta([['Cera de soja', 100]], 10), 7.4, 100, 1, [{ e: 'a', p: 1 }]);
assert.deepStrictEqual(pc.base.map(([, v]) => Math.round(v * 10) / 10), [83.3, 9.3]);
assert(Math.abs(pc.base.concat(pc.esencias).reduce((s, x) => s + x[1], 0) - 100) < 1e-9);
// El % de esencia del spray va y vuelve por la planilla; sin la fila, vale 3.
const aj = (rows) => fromSheet({ [T.aju]: [[], [], ...rows] });
assert.strictEqual(aj([]).ajustes.esenciaSpray, 3);
assert.strictEqual(aj([]).ajustes.polisorbatoSpray, 1);
const d4 = aj([['Esencia en los sprays', 0.045], ['Polisorbato por cada parte de esencia (sprays)', 2.5]]);
assert.strictEqual(d4.ajustes.esenciaSpray, 4.5);
assert.strictEqual(d4.ajustes.polisorbatoSpray, 2.5);
assert.deepStrictEqual(toSheet(d4).find((w) => w.tab === T.aju).rows.slice(-5, -2), [['Esencia en los sprays', 0.045], ['Polisorbato por cada parte de esencia (sprays)', 2.5], ['Alcohol en los sprays', 0.5]]);
assert.strictEqual(aj([]).ajustes.alcoholSpray, 50);
assert.strictEqual(aj([['Alcohol en los sprays', 0.6]]).ajustes.alcoholSpray, 60);
assert.deepStrictEqual([aj([]).ajustes.ceraAltaVela, aj([]).ajustes.ceraAltaMasaje], [0, 0]);
const d5 = aj([['Cera de alto punto de fusión en velas aromáticas', 0.1], ['Cera de alto punto de fusión en velas de masaje', 0.02]]);
assert.deepStrictEqual([d5.ajustes.ceraAltaVela, d5.ajustes.ceraAltaMasaje], [10, 2]);
assert.deepStrictEqual(toSheet(d5).find((w) => w.tab === T.aju).rows.slice(-2).map((r) => r[1]), [0.1, 0.02]);
assert(toSheet(d5).find((w) => w.tab === T.aju).rows.length <= 38); // la app limpia A3:B40
// Feria: productos de la web a precio de lista, con ids sin repetir.
const web = productosWeb().flatMap((c) => c.productos);
assert.deepStrictEqual(['Canelón · Vela 100 g', 'Piel de Seda · Vela de masaje', 'Una vela · Tarjeta de regalo'].map((n) => web.find((x) => x.nombre === n).precio), [22000, 25000, 35000]);
assert.strictEqual(new Set(web.map((x) => x.id)).size, 42);
// Cotizar: productos de la web + los de la planilla que no están en la web; un solo % para todo el pedido.
globalThis.db = { ...aj([]), productos: [
  { id: 'p0', tipo: 'vela', nombre: 'Piel de Seda', porLote: 1, horas: 1, precio: 25000, receta: [] },
  { id: 'p1', tipo: 'vela', nombre: 'Dulzura', porLote: 1, horas: 1, precio: 23000, receta: [] },
  { id: 'k2', tipo: 'kit', nombre: 'Kit Spa', precio: 69000, velas: ['Dulzura', 'Dulzura', 'Dulzura'] }] };
const cat = catalogo();
assert.deepStrictEqual(cat.map((g) => g.categoria).slice(-2), ['Tarjetas de regalo', 'Otros']);
assert.deepStrictEqual(cat.at(-1).productos.map((x) => x.nombre), ['Dulzura', 'Kit Spa']); // Piel de Seda ya está en la web
for (const x of web) assert(require('fs').existsSync(x.foto), `falta la foto ${x.foto}`);
const idDe = (n) => web.find((x) => x.nombre === n).id;
const cotiza = (items, desc, pago = 'transfer') => congelar({ items, desc, pago });
const q1 = cotiza([{ id: idDe('Canelón · Vela 200 g'), cant: 2 }, { id: idDe('La Quinta · Spray'), cant: 1 }], 20);
assert.deepStrictEqual([q1.subtotal, q1.total, q1.sinCosto], [98000, 78400, ['Canelón · Vela 200 g', 'La Quinta · Spray']]);
assert.deepStrictEqual(columnas(q1), { rebaja: true, titulo: 'Con 20% off' });
// 15% igual que la web, al peso; el costo de Piel de Seda sale de la planilla.
const q2 = cotiza([{ id: idDe('Piel de Seda · Vela de masaje'), cant: 1 }], 15);
assert.deepStrictEqual([q2.total, q2.sinCosto, q2.ganancia], [21250, [], 21250 - 8000 * 1]);
// Cada fila y cada total cierran aunque el % tenga decimales.
const q3 = cotiza([{ id: idDe('Canelón · Spray'), cant: 3 }, { id: 'p1', cant: 7 }], 12.5);
assert.strictEqual(q3.items.reduce((s, it) => s + it.precio * it.cant, 0), q3.total);
assert.strictEqual(columnas(q3).titulo, 'Con 12,5% off');
assert.deepStrictEqual(columnas(cotiza([{ id: 'p1', cant: 1 }], 0)), { rebaja: false, titulo: '' });
assert.deepStrictEqual([-5, 150, NaN].map((x) => cotiza([{ id: 'p1', cant: 1 }], x).total), [23000, 0, 23000]);
// Seña del 50% desde 24 velas con descuento y sin tarjeta; kits, sprays y tarjetas de regalo no son velas sueltas.
assert.strictEqual(cotiza([{ id: idDe('Canelón · Vela 100 g'), cant: 24 }], 30).sena, 184800);
assert.strictEqual(cotiza([{ id: idDe('Canelón · Vela 100 g'), cant: 24 }], 30, 'tarjeta').sena, 0);
assert.strictEqual(cotiza([{ id: idDe('Una vela · Tarjeta de regalo'), cant: 30 }, { id: 'k2', cant: 9 }], 30).sena, 0);
// Ya guardadas: descuentos mezclados = «Con descuento»; en la Feria el % va sobre el total, así que las filas no se tocan.
assert.deepStrictEqual(columnas({ subtotal: 200, total: 160, items: [{ lista: 100, precio: 70, cant: 1 }, { lista: 100, precio: 90, cant: 1 }] }), { rebaja: true, titulo: 'Con descuento' });
assert.strictEqual(columnas({ subtotal: 200, total: 160, items: [{ lista: 200, precio: 200, cant: 1 }] }).rebaja, false);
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
