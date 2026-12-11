(function () {
  var A = window.Afford;

  function val(id) {
    var el = document.getElementById(id);
    if (!el || el.value.trim() === "") return "";
    return el.value.trim();
  }

  function inputFromForm() {
    return {
      gross: val("gross"),
      takeHome: val("take-home"),
      living: val("living"),
      debts: val("debts"),
      ownership: val("ownership"),
      leftover: val("leftover"),
      bondShare: val("bond-share"),
      allShare: val("all-share"),
      cash: val("cash"),
      rate: val("rate"),
      years: val("years"),
      otherPercent: val("other-percent"),
      quote: val("quote"),
      vatVendor: document.getElementById("vat").checked
    };
  }

  function setText(id, value) {
    var el = document.getElementById(id);
    if (el) el.textContent = value;
  }

  function ruleNames(ids) {
    var names = {
      bond: "the bond's share of gross pay",
      all: "all the repayments together",
      month: "what is left after the bills"
    };
    var parts = [];
    for (var i = 0; i < ids.length; i++) parts.push(names[ids[i]] || ids[i]);
    if (parts.length === 1) return parts[0];
    if (parts.length === 2) return parts[0] + " and " + parts[1];
    return parts.slice(0, -1).join(", ") + ", and " + parts[parts.length - 1];
  }

  function limitSentence(out) {
    if (out.ceiling) return "This hit the top price the page will calculate.";
    if (out.price <= 0) return "Nothing fits. There is no bond room, and the cash does not cover a purchase.";
    if (out.noBond) return "The month has no room for a bond. This is a cash purchase, after transfer duty and the allowance.";
    if (out.cashBinds) return "The cash all goes to the costs, so the bond would be the whole price. The month could carry more, but there is no deposit. Many banks will not lend the full price.";
    if (out.noDeposit) return "The instalment is the most the month can carry, and the cash all goes to the costs. There is no deposit.";
    return "The instalment is the most the month can carry. Cash left after the costs is the deposit.";
  }

  function warnings(out) {
    var lines = [];
    var noAllowance = out.input.quote === null ? out.input.otherPercent === 0 : out.input.quote === 0;
    if (noAllowance) {
      lines.push("The allowance for the attorneys and the deeds office is zero. A real quote will pull this price down.");
    }
    if (out.input.ownership === 0) {
      lines.push("Rates, the levy, and insurance are zero. A real month is tighter than this.");
    }
    return lines;
  }

  function renderListing(raw) {
    var asking = val("listing");
    var el = document.getElementById("listing-out");
    if (asking === "") {
      el.textContent = "";
      return;
    }
    var listed = A.checkPrice(raw, asking);
    if (listed.error) {
      el.textContent = listed.error;
      return;
    }
    if (listed.fits) {
      var spare = listed.maxPrice - listed.asking;
      var bond = listed.row.instalment > 0 ? " The bond on it is " + A.money(listed.row.instalment, true) + " a month." : " It needs no bond.";
      el.textContent = "This listing is inside the price, with " + A.money(spare) + " to spare." + bond;
      return;
    }
    var bits = [];
    if (listed.row.cashShort > 0.5) {
      bits.push("The cash is " + A.money(listed.row.cashShort) + " short of the costs on transfer day.");
    }
    if (listed.row.monthShort > 0.5) {
      bits.push("The instalment would be " + A.money(listed.row.instalment, true) + ", which is " + A.money(listed.row.monthShort, true) + " over the month.");
    }
    bits.push("The price that fits is " + A.money(listed.maxPrice) + ".");
    el.textContent = bits.join(" ");
  }

  function render() {
    var raw = inputFromForm();
    var out = A.describe(raw);
    var warn = document.getElementById("warn");
    if (out.error) {
      setText("price", "\u2014");
      setText("summary", out.error);
      setText("instalment", "\u2014");
      setText("loan", "\u2014");
      setText("deposit", "\u2014");
      setText("duty", "\u2014");
      setText("other", "\u2014");
      setText("interest", "\u2014");
      setText("cap", "\u2014");
      setText("more-cash", "\u2014");
      setText("more-month", "\u2014");
      setText("terms", "");
      warn.textContent = "";
      renderListing(raw);
      return;
    }
    setText("price", A.money(out.price));
    setText("summary", limitSentence(out));
    setText("instalment", out.noBond ? "None" : A.money(out.instalment, true));
    setText("loan", A.money(out.loan));
    setText("deposit", A.money(out.deposit));
    setText("duty", out.input.vatVendor ? "None (VAT vendor)" : A.money(out.duty));
    setText("other", A.money(out.other));
    setText("interest", out.loan > 0 ? A.money(out.interest) : "None");
    setText("cap", A.money(out.limits.cap, true) + " a month, set by " + ruleNames(out.limits.binding));
    setText("more-cash", A.money(out.moreCash));
    setText("more-month", A.money(out.moreMonth));
    setText("terms", "20 years " + A.money(out.terms[20]) + ". 25 years " + A.money(out.terms[25]) + ". 30 years " + A.money(out.terms[30]) + ".");
    warn.textContent = warnings(out).join(" ");
    renderListing(raw);
  }

  var ids = ["gross", "take-home", "living", "debts", "ownership", "leftover", "bond-share", "all-share", "cash", "rate", "years", "other-percent", "quote", "vat", "listing"];
  for (var i = 0; i < ids.length; i++) {
    document.getElementById(ids[i]).addEventListener("input", render);
  }
  render();
})();
