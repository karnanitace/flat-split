import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  SAMPLE_IBAN,
  accountHolderError,
  buildPaymentQr,
  buildPurpose,
  formatIban,
  ibanError,
  normalizeAccountHolder,
  normalizeIban,
} from '../src/lib/sepaPayment.ts';

const IBAN = 'DE89370400440532013000';
const payment = { accountHolder: 'Anna Müller', iban: IBAN, amount: 23.61, purpose: 'Settle bills with Anna' };
const fields = (result) => result.payload.split('\n');

test('builds the exact EPC field layout', () => {
  assert.equal(
    buildPaymentQr(payment).payload,
    ['BCD', '002', '1', 'SCT', '', 'Anna Müller', IBAN, 'EUR23.61', '', '', 'Settle bills with Anna'].join('\n')
  );
});

test('amounts always use a dot and two decimals', () => {
  assert.equal(fields(buildPaymentQr({ ...payment, amount: 5 }))[7], 'EUR5.00');
  assert.equal(fields(buildPaymentQr({ ...payment, amount: 0.1 + 0.2 }))[7], 'EUR0.30');
  assert.equal(fields(buildPaymentQr({ ...payment, amount: 1234.5 }))[7], 'EUR1234.50');
  assert.equal(fields(buildPaymentQr({ ...payment, amount: 0.01 }))[7], 'EUR0.01');
  assert.equal(fields(buildPaymentQr({ ...payment, amount: 999999999.99 }))[7], 'EUR999999999.99');
});

test('refuses amounts a bank would reject', () => {
  for (const amount of [0, 0.004, -5, NaN, Infinity, 1000000000]) {
    const result = buildPaymentQr({ ...payment, amount });
    assert.equal(result.payload, null, `amount ${amount}`);
    assert.ok(result.error);
  }
});

test('a line break in a name or purpose cannot shift the IBAN field', () => {
  const attack = 'Anna\nDE02120300000000202051\nEUR1.00';
  const result = buildPaymentQr({ ...payment, accountHolder: attack, purpose: `x\n${attack}` });
  const lines = fields(result);
  assert.equal(lines.length, 11);
  assert.equal(lines[6], IBAN);
  assert.equal(lines[7], 'EUR23.61');
});

test('refuses invalid stored bank details', () => {
  assert.equal(buildPaymentQr({ ...payment, iban: 'DE89370400440532013001' }).payload, null);
  assert.equal(buildPaymentQr({ ...payment, accountHolder: '  ' }).payload, null);
});

test('stays within the 331 byte limit with the longest values', () => {
  const longest = buildPaymentQr({
    accountHolder: 'Я'.repeat(70),
    iban: 'MT84MALT011000012345MTLCAST001S',
    amount: 999999999.99,
    purpose: 'x'.repeat(500),
  });
  assert.equal(new TextEncoder().encode(longest.payload).length, 331);
  assert.equal(fields(longest).length, 11);

  // Four bytes per character leaves no room, so no broken code is produced
  const tooLong = buildPaymentQr({ ...payment, accountHolder: '😀'.repeat(69) + 'a', amount: 999999999.99 });
  assert.equal(tooLong.payload, null);
  assert.match(tooLong.error, /too long/);

  const typical = buildPaymentQr({ ...payment, purpose: 'x'.repeat(500) });
  assert.equal(fields(typical)[10].length, 140);
});

test('IBAN validation', () => {
  assert.equal(ibanError(IBAN), null);
  assert.equal(ibanError('NL91ABNA0417164300'), null);
  assert.equal(ibanError('FR1420041010050500013M02606'), null);
  assert.equal(ibanError('AT611904300234573201'), null);
  assert.match(ibanError(''), /Enter/);
  assert.match(ibanError('hello'), /look like/);
  assert.match(ibanError('GB29NWBK60161331926819'), /EEA/);
  assert.match(ibanError('US64SVBKUS6S3300958879'), /EEA/);
  assert.match(ibanError('DE8937040044053201300'), /22 characters/);
  assert.match(ibanError('DE89370400440532013001'), /valid/);
  assert.match(ibanError('DE98370400440532013000'), /valid/);
});

test('pasted IBANs are cleaned up', () => {
  assert.equal(normalizeIban(' de89 3704 0044-0532 0130 00\n'), IBAN);
  assert.equal(formatIban(IBAN), 'DE89 3704 0044 0532 0130 00');
});

test('the sample IBAN passes the checksum but has no bank code', () => {
  assert.equal(ibanError(SAMPLE_IBAN), null);
  assert.equal(SAMPLE_IBAN.slice(4, 12), '00000000');
});

test('account holder names', () => {
  assert.equal(normalizeAccountHolder('  Anna \n  Müller​ '), 'Anna Müller');
  assert.equal(accountHolderError('Anna Müller'), null);
  assert.equal(accountHolderError('Анна'), null);
  assert.ok(accountHolderError(''));
  assert.ok(accountHolderError('12345'));
  assert.ok(accountHolderError('a'.repeat(71)));
  assert.equal(accountHolderError('a'.repeat(70)), null);
});

test('purpose reads naturally and only uses SEPA characters', () => {
  assert.equal(buildPurpose('Anna', 'test flat 1'), 'Settle bills with Anna - test flat 1');
  assert.equal(buildPurpose('Jürgen Weiß', 'WG Köln'), 'Settle bills with Juergen Weiss - WG Koeln');
  assert.equal(buildPurpose('José', 'Flat 🏠 & Co'), 'Settle bills with Jose - Flat Co');
  assert.equal(buildPurpose('Анна', '🏠'), 'Settle bills');
  assert.ok(buildPurpose('a'.repeat(200), 'b'.repeat(200)).length <= 140);
});
