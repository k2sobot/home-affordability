const assert = require("assert");
const A = require("./calc.js");

function dutyManual(price) {
  if (!(price > 0) || price <= 1210000) return 0;
  if (price <= 1663800) return (price - 1210000) * 0.03;
  if (price <= 2329300) return 13614 + (price - 1663800) * 0.06;
  if (price <= 2994800) return 53544 + (price - 2329300) * 0.08;
  if (price <= 13310000) return 106784 + (price - 2994800) * 0.11;
  return 1241456 + (price - 13310000) * 0.13;
}

const dutyCases = [
  [0, 0],
  [1210000, 0],
  [1210001, 0.03],
  [1500000, 8700],
  [1663800, 13614],
  [2000000, 33786],
  [2329300, 53544],
  [2500000, 67200],
  [2994800, 106784],
  [5000000, 327356],
  [13310000, 1241456],
  [13310001, 1241456.13],
  [20000000, 2111156]
];
for (const [price, expected] of dutyCases) {
  const got = A.transferDuty(price);
  assert.ok(Math.abs(got - expected) < 0.001, price + " duty " + got + " != " + expected);
  assert.ok(Math.abs(got - dutyManual(price)) < 1e-6);
}

// Bracket edges agree from both sides, within a cent.
const edges = [1210000, 1663800, 2329300, 2994800, 13310000];
for (const edge of edges) {
  const at = A.transferDuty(edge);
  const above = A.transferDuty(edge + 0.01);
  assert.ok(Math.abs(at - above) < 0.02, "jump at " + edge);
}

function pmtFormula(principal, annual, years) {
  const r = annual / 100 / 12;
  const n = years * 12;
  const g = Math.pow(1 + r, n);
  return principal * r * g / (g - 1);
}

const pmt = A.instalment(1000000, 10.75, 20);
assert.ok(Math.abs(pmt - pmtFormula(1000000, 10.75, 20)) < 1e-6);
const back = A.loanFromInstalment(pmt, 10.75, 20);
assert.ok(Math.abs(back - 1000000) < 0.01, back);
assert.strictEqual(A.instalment(0, 10.75, 20), 0);
assert.strictEqual(A.loanFromInstalment(0, 10.75, 20), 0);
const zeroRate = A.loanFromInstalment(10000, 0, 20);
assert.strictEqual(zeroRate, 2400000);

function base(over) {
  return Object.assign({
    gross: 45000,
    takeHome: 36000,
    living: 16000,
    debts: 4500,
    ownership: 2500,
    leftover: 2000,
    bondShare: 30,
    allShare: 40,
    cash: 180000,
    rate: 10.75,
    years: 20,
    otherPercent: 2.5,
    quote: null,
    vatVendor: false
  }, over);
}

// Rate 0, no duty, no allowance, no cash: price is the loan, loan = cap * months.
{
  const out = A.describe(base({
    rate: 0, cash: 0, otherPercent: 0, vatVendor: true,
    gross: 100000, takeHome: 100000, living: 0, debts: 0, ownership: 0, leftover: 0,
    bondShare: 10, allShare: 80
  }));
  assert.ifError(out.error);
  // cap = min(10000, 80000, 100000) = 10000; loan = 10000 * 240
  assert.strictEqual(out.limits.cap, 10000);
  assert.strictEqual(out.price, 2400000);
  assert.ok(Math.abs(out.loan - 2400000) < 0.01);
  assert.deepStrictEqual(out.limits.binding, ["bond"]);
}

// Cash runs out on the allowance before the loan does.
{
  const out = A.describe(base({
    rate: 0, cash: 100000, otherPercent: 10, vatVendor: true,
    gross: 500000, takeHome: 500000, living: 0, debts: 0, ownership: 0, leftover: 0,
    bondShare: 30, allShare: 80, years: 20
  }));
  assert.ifError(out.error);
  assert.strictEqual(out.price, 1000000);
  assert.ok(out.cashBinds);
  assert.ok(!out.monthBinds);
}

// Cash buy. Duty on R1 500 000 is R8 700, so cash of R1 508 700 buys exactly that with no bond.
{
  const out = A.describe(base({
    rate: 0, cash: 1508700, otherPercent: 0, vatVendor: false,
    gross: 0, takeHome: 0, living: 0, debts: 0, ownership: 0, leftover: 0,
    bondShare: 30, allShare: 40
  }));
  assert.ifError(out.error);
  assert.strictEqual(out.limits.cap, 0);
  assert.strictEqual(out.price, 1500000);
  assert.ok(out.loan < 0.01);
  assert.ok(Math.abs(out.duty - 8700) < 0.01);
  assert.ok(out.noBond);
}

// A VAT vendor sale skips duty, so the same cash buys the cash itself.
{
  const out = A.describe(base({
    rate: 0, cash: 1508700, otherPercent: 0, vatVendor: true,
    gross: 0, takeHome: 0, living: 0, debts: 0, ownership: 0, leftover: 0
  }));
  assert.strictEqual(out.price, 1508700);
  assert.strictEqual(out.duty, 0);
}

// Existing debt pulls the all-repayments ceiling under the bond share.
// Take-home is kept high so the month itself is not the thing that binds.
{
  const shape = { cash: 5000000, otherPercent: 0, vatVendor: true, takeHome: 45000, living: 0, ownership: 0, leftover: 0 };
  const loose = A.describe(base(Object.assign({}, shape, { debts: 0 })));
  const tight = A.describe(base(Object.assign({}, shape, { debts: 10000 })));
  assert.ok(tight.limits.caps.all < tight.limits.caps.bond);
  assert.ok(tight.limits.caps.all < tight.limits.caps.month);
  assert.deepStrictEqual(tight.limits.binding, ["all"]);
  assert.strictEqual(tight.limits.cap, 8000);
  assert.ok(tight.price < loose.price);
}

// More cash never lowers the price. More take-home never lowers it.
{
  const a = A.describe(base({ cash: 100000 }));
  const b = A.describe(base({ cash: 400000 }));
  const c = A.describe(base({ gross: 70000, takeHome: 50000, cash: 400000 }));
  assert.ok(b.price >= a.price);
  assert.ok(c.price >= b.price);
}

// One rand past the answer does not fit. Independent of the search.
function fits(price, input, cap) {
  const clean = A.normalize(input);
  const row = A.atPrice(clean, price, cap);
  return row.fits;
}
{
  const input = base();
  const out = A.describe(input);
  assert.ifError(out.error);
  assert.ok(out.price > 100000, out.price);
  assert.strictEqual(fits(out.price, input, out.limits.cap), true);
  assert.strictEqual(fits(out.price + 1, input, out.limits.cap), false);
  // The month is the tighter of 30% of 45 000 = 13 500, all-repayments 18 000 - 4 500 = 13 500,
  // and 36 000 - 16 000 - 4 500 - 2 500 - 2 000 = 11 000.
  assert.strictEqual(out.limits.cap, 11000);
  assert.deepStrictEqual(out.limits.binding, ["month"]);
  assert.ok(out.monthBinds);
  assert.ok(out.moreCash > out.price);
  assert.ok(out.moreMonth > out.price);
}

// A fixed quote replaces the percent.
{
  const percent = A.describe(base({ cash: 200000, quote: null, otherPercent: 10, vatVendor: true, rate: 0,
    gross: 0, takeHome: 0, living: 0, debts: 0, ownership: 0, leftover: 0 }));
  const quote = A.describe(base({ cash: 200000, quote: 50000, otherPercent: 10, vatVendor: true, rate: 0,
    gross: 0, takeHome: 0, living: 0, debts: 0, ownership: 0, leftover: 0 }));
  // Cash pays the allowance first. What remains buys the house, and there is no bond.
  // 1.10 * price = 200 000, so the price is R181 818.
  assert.strictEqual(percent.price, 181818);
  assert.ok(percent.loan < 0.5);
  assert.strictEqual(quote.price, 150000);
  assert.strictEqual(quote.other, 50000);
}

// Listing inside and outside the price.
{
  const input = base({ rate: 0, cash: 100000, otherPercent: 10, vatVendor: true,
    gross: 0, takeHome: 0, living: 0, debts: 0, ownership: 0, leftover: 0 });
  const under = A.checkPrice(input, 50000);
  const over = A.checkPrice(input, 2500000);
  assert.strictEqual(under.fits, true);
  assert.ok(under.gap < 0);
  assert.strictEqual(over.fits, false);
  assert.ok(over.row.cashShort > 0);
}

// Guards.
assert.ok(A.describe(base({ takeHome: 50000 })).error);
assert.ok(A.describe(base({ cash: -1 })).error);
assert.ok(A.describe(base({ rate: 40 })).error);
assert.ok(A.describe(base({ gross: "" })).error);
assert.ok(A.describe(base({ quote: "nope" })).error);
assert.ok(A.checkPrice(base(), -5).error);

// 30 years borrows more than 20 when the month is the limit and cash is ample.
{
  const out = A.describe(base({ cash: 20000000, otherPercent: 0, vatVendor: true }));
  assert.ok(out.terms[30] > out.terms[20], out.terms);
  assert.ok(out.interest > 0);
}

console.log("ok", dutyCases.length, "duty rows, price sample", A.money(A.describe(base()).price));
