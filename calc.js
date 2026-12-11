(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.Afford = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  // SARS transfer duty. The 2027 year (from 1 April 2026) is unchanged from the
  // 2026 year (from 1 April 2025). Read from the SARS transfer duty page on
  // 11 December 2026. Natural person, or anyone who is not buying a VAT supply.
  var PRIME = 10.75;

  function num(value) {
    if (value === null || value === undefined || value === "") return null;
    var n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? n : null;
  }

  function transferDuty(price) {
    if (!(price > 0)) return 0;
    if (price <= 1210000) return 0;
    if (price <= 1663800) return (price - 1210000) * 0.03;
    if (price <= 2329300) return 13614 + (price - 1663800) * 0.06;
    if (price <= 2994800) return 53544 + (price - 2329300) * 0.08;
    if (price <= 13310000) return 106784 + (price - 2994800) * 0.11;
    return 1241456 + (price - 13310000) * 0.13;
  }

  function instalment(principal, annualPercent, years) {
    var r = annualPercent / 100 / 12;
    var n = years * 12;
    if (!(principal > 0) || !(n > 0)) return 0;
    if (Math.abs(r) < 1e-14) return principal / n;
    var growth = Math.pow(1 + r, n);
    if (!Number.isFinite(growth)) return null;
    return principal * r * growth / (growth - 1);
  }

  function loanFromInstalment(payment, annualPercent, years) {
    var r = annualPercent / 100 / 12;
    var n = years * 12;
    if (!(payment > 0) || !(n > 0)) return 0;
    if (Math.abs(r) < 1e-14) return payment * n;
    var growth = Math.pow(1 + r, n);
    if (!Number.isFinite(growth)) return null;
    return payment * (growth - 1) / (r * growth);
  }

  function money(n, cents) {
    if (!Number.isFinite(n)) return "\u2014";
    var sign = n < 0 ? "\u2212" : "";
    var v = Math.abs(n);
    var body;
    if (cents) {
      var fixed = (Math.round(v * 100) / 100).toFixed(2).split(".");
      body = fixed[0].replace(/\B(?=(\d{3})+(?!\d))/g, " ") + "." + fixed[1];
    } else {
      body = String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
    }
    return sign + "R" + body;
  }

  function normalize(input) {
    var gross = num(input.gross);
    var takeHome = num(input.takeHome);
    var living = num(input.living);
    var debts = num(input.debts);
    var ownership = num(input.ownership);
    var leftover = num(input.leftover);
    var bondShare = num(input.bondShare);
    var allShare = num(input.allShare);
    var cash = num(input.cash);
    var rate = num(input.rate);
    var years = num(input.years);
    var otherPercent = num(input.otherPercent);
    var quote = input.quote === null || input.quote === undefined || input.quote === ""
      ? null
      : num(input.quote);
    if ([gross, takeHome, living, debts, ownership, leftover, bondShare, allShare, cash, rate, years, otherPercent].indexOf(null) !== -1) {
      return { error: "Fill in every field with a number." };
    }
    if (input.quote !== null && input.quote !== undefined && input.quote !== "" && quote === null) {
      return { error: "The quote has to be a number, or left blank." };
    }
    var amounts = [gross, takeHome, living, debts, ownership, leftover, cash];
    for (var i = 0; i < amounts.length; i++) {
      if (amounts[i] < 0) return { error: "Amounts cannot be negative." };
    }
    if (quote !== null && quote < 0) return { error: "The quote cannot be negative." };
    if (takeHome > gross + 0.001) return { error: "Take-home cannot be more than gross pay." };
    if (bondShare < 0 || bondShare > 80 || allShare < 0 || allShare > 80) {
      return { error: "Those shares of gross pay need to be from 0 to 80." };
    }
    if (otherPercent < 0 || otherPercent > 15) {
      return { error: "The allowance needs to be from 0% to 15% of the price." };
    }
    if (rate < 0 || rate > 30) return { error: "The rate needs to be from 0% to 30%." };
    years = Math.round(years);
    if (years < 1 || years > 30) return { error: "The term needs to be from 1 to 30 years." };
    return {
      gross: gross,
      takeHome: takeHome,
      living: living,
      debts: debts,
      ownership: ownership,
      leftover: leftover,
      bondShare: bondShare,
      allShare: allShare,
      cash: cash,
      rate: rate,
      years: years,
      otherPercent: otherPercent,
      quote: quote,
      vatVendor: Boolean(input.vatVendor)
    };
  }

  function room(input) {
    var bond = input.gross * input.bondShare / 100;
    var all = input.gross * input.allShare / 100 - input.debts;
    var month = input.takeHome - input.living - input.debts - input.ownership - input.leftover;
    var caps = [
      { id: "bond", amount: bond },
      { id: "all", amount: all },
      { id: "month", amount: month }
    ];
    var lowest = caps[0].amount;
    for (var i = 1; i < caps.length; i++) {
      if (caps[i].amount < lowest) lowest = caps[i].amount;
    }
    var cap = lowest > 0 ? lowest : 0;
    var binding = [];
    for (var j = 0; j < caps.length; j++) {
      if (Math.abs(caps[j].amount - lowest) < 0.005) binding.push(caps[j].id);
    }
    return {
      cap: cap,
      lowest: lowest,
      binding: binding,
      caps: { bond: bond, all: all, month: month }
    };
  }

  function otherCosts(price, input) {
    if (input.quote !== null) return input.quote;
    return price * input.otherPercent / 100;
  }

  function atPrice(input, price, cap) {
    var duty = input.vatVendor ? 0 : transferDuty(price);
    var other = otherCosts(price, input);
    var cashCosts = duty + other;
    var maxLoan = loanFromInstalment(cap, input.rate, input.years);
    if (maxLoan === null) return { error: "That rate cannot be used." };
    if (cashCosts > input.cash + 0.005) {
      return {
        fits: false,
        price: price,
        duty: duty,
        other: other,
        cashShort: cashCosts - input.cash,
        loan: null,
        instalment: null,
        deposit: 0,
        cashLeft: 0,
        maxLoan: maxLoan,
        monthShort: 0
      };
    }
    var spare = input.cash - cashCosts;
    var loan = Math.max(0, price - spare);
    var cashLeft = Math.max(0, spare - price);
    var deposit = price - loan;
    var pmt = instalment(loan, input.rate, input.years);
    if (pmt === null) return { error: "That rate cannot be used." };
    var fits = loan <= maxLoan + 0.5;
    return {
      fits: fits,
      price: price,
      duty: duty,
      other: other,
      cashShort: 0,
      loan: loan,
      instalment: pmt,
      deposit: deposit,
      cashLeft: cashLeft,
      maxLoan: maxLoan,
      monthShort: fits ? 0 : pmt - cap
    };
  }

  var PRICE_CEILING = 500000000;

  function maxPrice(input, cap) {
    var hi = loanFromInstalment(cap, input.rate, input.years);
    if (hi === null) return { error: "That rate cannot be used." };
    hi = Math.floor(hi + input.cash);
    if (!Number.isFinite(hi) || hi < 0) hi = 0;
    if (hi > PRICE_CEILING) hi = PRICE_CEILING;
    var lo = 0;
    var best = 0;
    while (lo <= hi) {
      var mid = Math.floor((lo + hi) / 2);
      var row = atPrice(input, mid, cap);
      if (row.error) return row;
      if (row.fits) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    var detail = atPrice(input, best, cap);
    detail.ceiling = best === PRICE_CEILING && detail.fits;
    return detail;
  }

  function describe(input) {
    var clean = normalize(input);
    if (clean.error) return clean;
    var limits = room(clean);
    var found = maxPrice(clean, limits.cap);
    if (found.error) return found;
    var terms = {};
    var termYears = [20, 25, 30];
    for (var i = 0; i < termYears.length; i++) {
      var y = termYears[i];
      if (y === clean.years) {
        terms[y] = found.price;
        continue;
      }
      var alt = maxPrice(Object.assign({}, clean, { years: y }), limits.cap);
      if (alt.error) return alt;
      terms[y] = alt.price;
    }
    var fullLoan = found.loan !== null && found.loan >= found.maxLoan - 1;
    var feesEatCash = found.deposit < 1 && found.price > 0;
    var interest = found.loan > 0 ? found.instalment * clean.years * 12 - found.loan : 0;
    var richer = maxPrice(Object.assign({}, clean, { cash: clean.cash + 50000 }), limits.cap);
    var looser = maxPrice(clean, limits.cap + 1000);
    if (richer.error) return richer;
    if (looser.error) return looser;
    return {
      input: clean,
      limits: limits,
      price: found.price,
      loan: found.loan,
      instalment: found.instalment,
      deposit: found.deposit,
      duty: found.duty,
      other: found.other,
      cashLeft: found.cashLeft,
      maxLoan: found.maxLoan,
      interest: interest,
      terms: terms,
      monthBinds: fullLoan,
      cashBinds: !fullLoan && feesEatCash,
      noDeposit: fullLoan && feesEatCash,
      moreCash: richer.price,
      moreMonth: looser.price,
      ceiling: Boolean(found.ceiling),
      noBond: limits.cap === 0
    };
  }

  function checkPrice(input, price) {
    var clean = normalize(input);
    if (clean.error) return clean;
    var asking = num(price);
    if (asking === null) return { error: "Enter the listing price as a number." };
    if (asking < 0) return { error: "The listing price cannot be negative." };
    if (asking > PRICE_CEILING) return { error: "That listing is past what this page will work out." };
    var limits = room(clean);
    var row = atPrice(clean, asking, limits.cap);
    if (row.error) return row;
    var top = maxPrice(clean, limits.cap);
    if (top.error) return top;
    return {
      input: clean,
      limits: limits,
      asking: asking,
      fits: row.fits,
      row: row,
      maxPrice: top.price,
      gap: asking - top.price
    };
  }

  return {
    PRIME: PRIME,
    transferDuty: transferDuty,
    instalment: instalment,
    loanFromInstalment: loanFromInstalment,
    money: money,
    describe: describe,
    checkPrice: checkPrice,
    atPrice: atPrice,
    normalize: normalize,
    room: room
  };
});
