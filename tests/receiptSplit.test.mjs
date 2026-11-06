import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  computeSplit,
  normalizeLines,
  reconcileReceipt,
  resolveAssignments,
  unitsLeft,
} from '../src/lib/receiptSplit.ts';

const abc = 'abc';
const xyz = 'xyz';
const members = [abc, xyz];

const line = (name, price, extra = {}) => ({
  name,
  price,
  quantity: 1,
  kind: 'item',
  linkedTo: null,
  detail: null,
  ...extra,
});

const split = (lines, overrides, { mode = 'select', payerId = abc, selected = members } = {}) =>
  computeSplit(lines, resolveAssignments(lines, overrides, { mode, payerId, selected }));

const amountOf = (result, id) => result.shares.find((s) => s.userId === id)?.amount ?? 0;
const sum = (result) => Math.round(result.shares.reduce((t, s) => t + s.amount * 100, 0)) / 100;

// What the AI should return for the two sample receipts.
const kashmirRaw = [
  { name: 'SHAN Bombay biryani 60g', lineTotal: 0.99, quantity: 1, kind: 'item' },
  { name: 'Wai Wai nudel chicken flov', lineTotal: 4.74, quantity: 6, kind: 'item', detail: '6 × 0,79' },
  { name: 'Chilli', lineTotal: 0.94, quantity: 1, kind: 'item', detail: '0,118 kg × 7,99 €/kg' },
  { name: 'Trs Chana Dal 500g', lineTotal: 1.99, quantity: 1, kind: 'item' },
  { name: 'neal poha thin 250g', lineTotal: 2.49, quantity: 1, kind: 'item' },
  { name: 'neal poha thin 250g', lineTotal: 2.49, quantity: 1, kind: 'item' },
  { name: 'crushed pickle satrangi 75', lineTotal: 3.99, quantity: 1, kind: 'item' },
];

const kauflandRaw = [
  { name: '1 Euro Artikel', lineTotal: 1.0, quantity: 1, kind: 'item' },
  { name: 'Biol. Junge Erbsen', lineTotal: 1.99, quantity: 1, kind: 'item' },
  { name: 'Gyoza Huhn Gemüse', lineTotal: 2.49, quantity: 1, kind: 'item' },
  { name: 'Buttercroissant', lineTotal: 1.47, quantity: 3, kind: 'item' },
  { name: 'Butter-Schokobröt.', lineTotal: 1.3, quantity: 2, kind: 'item' },
  { name: 'bev.DeoRoll MF50ml', lineTotal: 0.6, quantity: 1, kind: 'item' },
  { name: 'Lays Sour Cream', lineTotal: 0.99, quantity: 1, kind: 'item' },
  { name: 'Warsteiner Dose', lineTotal: 1.98, quantity: 2, kind: 'item' },
  { name: 'Pfandartikel', lineTotal: 0.5, quantity: 2, kind: 'deposit', appliesTo: 7 },
];

test('Kashmir receipt: lines add up to the printed total', () => {
  const { lines, total } = reconcileReceipt(normalizeLines(kashmirRaw), 17.63);
  assert.equal(total, 17.63);
  assert.equal(lines.length, 7);
});

test('Kaufland receipt: Pfand links to the beer and the total matches', () => {
  const { lines, total } = reconcileReceipt(normalizeLines(kauflandRaw), 12.32);
  assert.equal(total, 12.32);
  assert.equal(lines.length, 9);
  assert.equal(lines[8].kind, 'deposit');
  assert.equal(lines[8].linkedTo, 7);
});

test('6 Wai Wai split 2 and 4', () => {
  const lines = normalizeLines(kashmirRaw).slice(1, 2);
  const result = split(lines, { 0: { type: 'units', units: { abc: 2, xyz: 4 } } });
  assert.equal(amountOf(result, abc), 1.58);
  assert.equal(amountOf(result, xyz), 3.16);
  assert.deepEqual(result.unassigned, []);
});

test('a line stays unassigned until every piece has a taker', () => {
  const lines = normalizeLines(kashmirRaw).slice(1, 2);
  const assignment = { type: 'units', units: { abc: 2, xyz: 3 } };
  assert.deepEqual(split(lines, { 0: assignment }).unassigned, [0]);
  assert.equal(unitsLeft(lines[0], assignment), 1);
});

test('weighed goods are one line, not 0.118 pieces', () => {
  const [chilli] = normalizeLines([{ name: 'Chilli', lineTotal: 0.94, quantity: 0.118, kind: 'item' }]);
  assert.equal(chilli.quantity, 1);
});

test('Pfand follows the beer by default', () => {
  const lines = normalizeLines(kauflandRaw).slice(7);
  lines[1].linkedTo = 0;
  const result = split(lines, { 0: { type: 'units', units: { abc: 1, xyz: 1 } } });
  assert.equal(amountOf(result, abc), 1.24);
  assert.equal(amountOf(result, xyz), 1.24);
  assert.deepEqual(result.unassigned, []);
});

test('xyz takes both bottles home, so xyz carries all the Pfand', () => {
  const lines = normalizeLines(kauflandRaw).slice(7);
  lines[1].linkedTo = 0;
  const result = split(lines, {
    0: { type: 'units', units: { abc: 1, xyz: 1 } },
    1: { type: 'units', units: { xyz: 2 } },
  });
  assert.equal(amountOf(result, abc), 0.99);
  assert.equal(amountOf(result, xyz), 1.49);
  assert.equal(result.shares.find((s) => s.userId === xyz).deposit, 0.5);
});

test('Pfand waits for its product instead of being flagged separately', () => {
  const lines = normalizeLines(kauflandRaw).slice(7);
  lines[1].linkedTo = 0;
  assert.deepEqual(split(lines, {}).unassigned, [0]);
});

test("abc's 2 € Pfand coupon: 12 € of items, 10 € paid, split on 12", () => {
  const raw = [
    { name: 'Groceries', lineTotal: 12, quantity: 1, kind: 'item' },
    { name: 'Pfandbon', lineTotal: -2, quantity: 1, kind: 'refund' },
  ];
  const { lines, total } = reconcileReceipt(normalizeLines(raw), 10);
  assert.equal(total, 10);

  const result = split(lines, { 0: { type: 'even', people: members } });
  assert.equal(amountOf(result, xyz), 6); // not 5
  assert.equal(amountOf(result, abc), 4); // 6 minus the coupon
  assert.equal(sum(result), total);
  assert.equal(result.shares.find((s) => s.userId === abc).refund, 2);
});

test('the same coupon holds in "Split all equally"', () => {
  const lines = normalizeLines([
    { name: 'Groceries', lineTotal: 12, quantity: 1, kind: 'item' },
    { name: 'Leergut', lineTotal: -2, quantity: 1, kind: 'refund' },
  ]);
  const result = split(lines, {}, { mode: 'all' });
  assert.equal(amountOf(result, xyz), 6);
  assert.equal(amountOf(result, abc), 4);
});

test('abc paid but the coupon was xyz: xyz still gets the credit', () => {
  const lines = normalizeLines([
    { name: 'Groceries', lineTotal: 12, quantity: 1, kind: 'item' },
    { name: 'Pfandbon', lineTotal: -2, quantity: 1, kind: 'refund' },
  ]);
  const result = split(lines, { 1: { type: 'even', people: [xyz] } }, { mode: 'all' });
  assert.equal(amountOf(result, abc), 6);
  assert.equal(amountOf(result, xyz), 4);
});

test('a refund bigger than a share goes negative and still balances', () => {
  const lines = normalizeLines([
    { name: 'Gum', lineTotal: 1, quantity: 1, kind: 'item' },
    { name: 'Bread', lineTotal: 9, quantity: 1, kind: 'item' },
    { name: 'Leergut', lineTotal: -3, quantity: 1, kind: 'refund' },
  ]);
  const result = split(lines, {
    0: { type: 'even', people: [xyz] },
    1: { type: 'even', people: [abc] },
    2: { type: 'even', people: [xyz] },
  });
  assert.equal(amountOf(result, xyz), -2);
  assert.equal(sum(result), 7);
});

test('voucher under Summe: printed total of 12 still means 10 was charged', () => {
  const lines = normalizeLines([
    { name: 'Groceries', lineTotal: 12, quantity: 1, kind: 'item' },
    { name: 'Pfandbon', lineTotal: 2, quantity: 1, kind: 'refund' },
  ]);
  const reconciled = reconcileReceipt(lines, 12);
  assert.equal(reconciled.total, 10);
  assert.equal(reconciled.lines.length, 2);
});

test('coupon missing from the lines becomes a line someone must claim', () => {
  const lines = normalizeLines([{ name: 'Groceries', lineTotal: 12, quantity: 1, kind: 'item' }]);
  const reconciled = reconcileReceipt(lines, 10);
  assert.equal(reconciled.lines[1].kind, 'adjustment');
  assert.equal(reconciled.lines[1].price, -2);

  const open = split(reconciled.lines, { 0: { type: 'even', people: members } });
  assert.deepEqual(open.unassigned, [1]);

  const claimed = split(reconciled.lines, {
    0: { type: 'even', people: members },
    1: { type: 'even', people: [abc] },
  });
  assert.equal(amountOf(claimed, xyz), 6);
  assert.equal(sum(claimed), 10);
});

test('a discount on one product follows that product', () => {
  const lines = normalizeLines([
    { name: 'Cheese', lineTotal: 4, quantity: 1, kind: 'item' },
    { name: 'Bread', lineTotal: 2, quantity: 1, kind: 'item' },
    { name: 'Rabatt', lineTotal: -1, quantity: 1, kind: 'discount', appliesTo: 0 },
  ]);
  const result = split(lines, {
    0: { type: 'even', people: [abc] },
    1: { type: 'even', people: [xyz] },
  });
  assert.equal(amountOf(result, abc), 3);
  assert.equal(amountOf(result, xyz), 2);
});

test('a receipt-wide discount is shared by product value, ignoring Pfand', () => {
  const lines = normalizeLines([
    { name: 'Cheese', lineTotal: 6, quantity: 1, kind: 'item' },
    { name: 'Bread', lineTotal: 2, quantity: 1, kind: 'item' },
    { name: 'Pfand', lineTotal: 4, quantity: 1, kind: 'deposit' },
    { name: '10% Coupon', lineTotal: -0.8, quantity: 1, kind: 'discount' },
  ]);
  const result = split(lines, {
    0: { type: 'even', people: [abc] },
    1: { type: 'even', people: [xyz] },
    2: { type: 'even', people: [xyz] },
  });
  assert.equal(amountOf(result, abc), 5.4);
  assert.equal(amountOf(result, xyz), 5.8);
});

test('odd cents never go missing', () => {
  const lines = [line('Odd', 10), line('Croissants', 1.47, { quantity: 3 })];
  const result = split(lines, {
    0: { type: 'even', people: [abc, xyz, 'third'] },
    1: { type: 'even', people: [abc, xyz] },
  });
  assert.equal(sum(result), 11.47);
});

test('splits always add up to the amount paid on a full receipt', () => {
  const { lines, total } = reconcileReceipt(normalizeLines(kauflandRaw), 12.32);
  const overrides = Object.fromEntries(
    lines.map((l, i) => [i, l.kind === 'deposit' ? { type: 'units', units: { xyz: 2 } } : { type: 'even', people: members }])
  );
  const result = split(lines, overrides);
  assert.deepEqual(result.unassigned, []);
  assert.equal(sum(result), total);
});

test('labels are corrected by sign, and a missing label falls back to the name', () => {
  const lines = normalizeLines([
    { name: 'Einweggrill', lineTotal: 3.99, kind: 'item' },
    { name: 'Pfand', lineTotal: -0.25, kind: 'deposit' },
    { name: 'Mystery', lineTotal: -1, kind: 'item' },
    { name: 'Leergut', lineTotal: 2 },
    { name: 'Pfandartikel', lineTotal: 0.25 },
  ]);
  assert.deepEqual(lines.map((l) => l.kind), ['item', 'refund', 'discount', 'refund', 'deposit']);
  assert.equal(lines[3].price, -2);
});

test('links survive dropped lines and ignore non-products', () => {
  const lines = normalizeLines([
    { name: '', lineTotal: 1, kind: 'item' },
    { name: 'Beer', lineTotal: 1, kind: 'item' },
    { name: 'Pfand', lineTotal: 0.25, kind: 'deposit', appliesTo: 1 },
    { name: 'Pfand', lineTotal: 0.25, kind: 'deposit', appliesTo: 2 },
  ]);
  assert.equal(lines[1].linkedTo, 0);
  assert.equal(lines[2].linkedTo, null);
});
