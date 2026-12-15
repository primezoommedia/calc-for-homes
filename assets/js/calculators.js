/* Calc for Homes (placeholder name) — calculator maths + page wiring.
   Pure functions are exported for Node tests (tests/calc.test.js).
   Rename: change SITE.name / SITE.tagline here and the visible text in the HTML
   (see README.md "Renaming the site"). */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); }
  else { root.CFH = factory(); }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var SITE = {
    name: "Calc for Homes",
    tagline: "Free Real Estate Calculators for Buyers, Investors & Agents",
    domain: "https://calcforhomes.com" /* placeholder — update when domain is final */
  };

  /* ---------- helpers ---------- */
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function clampMin(v, min) { return Math.max(num(v), min); }
  function safeDiv(a, b) { return b === 0 || !isFinite(a / b) ? 0 : a / b; }

  /* Monthly rate from a nominal annual rate %.
     compoundingPerYear: 12 = monthly (most countries), 2 = semi-annual (Canada). */
  function monthlyRate(annualRatePct, compoundingPerYear) {
    var r = num(annualRatePct) / 100, m = compoundingPerYear || 12;
    if (r <= 0) return 0;
    if (m === 12) return r / 12;
    return Math.pow(1 + r / m, m / 12) - 1;
  }

  /* Level monthly payment. Zero-rate safe. */
  function mortgagePayment(principal, annualRatePct, years, compoundingPerYear) {
    var P = clampMin(principal, 0), n = Math.round(clampMin(years, 0) * 12);
    if (P === 0 || n === 0) return 0;
    var i = monthlyRate(annualRatePct, compoundingPerYear);
    if (i === 0) return P / n;
    return P * i / (1 - Math.pow(1 + i, -n));
  }

  /* Simulate a loan month by month.
     opts: extraMonthly, lumpSum, lumpMonth (1-based), biweekly (pay half the
     monthly payment every 2 weeks = 26 half-payments a year, modelled as a
     monthly equivalent of payment*26/24 with the extra applied to principal). */
  function amortize(principal, annualRatePct, years, opts) {
    opts = opts || {};
    var P = clampMin(principal, 0), n = Math.round(clampMin(years, 0) * 12);
    var i = monthlyRate(annualRatePct, opts.compoundingPerYear);
    var base = mortgagePayment(P, annualRatePct, years, opts.compoundingPerYear);
    var extra = clampMin(opts.extraMonthly, 0);
    if (opts.biweekly) extra += base * 26 / 24 - base; /* one extra payment a year */
    var lump = clampMin(opts.lumpSum, 0), lumpMonth = Math.max(1, Math.round(num(opts.lumpMonth) || 12));
    var balance = P, totalInterest = 0, month = 0, rows = [], yearly = [];
    var yInterest = 0, yPrincipal = 0;
    while (balance > 0.005 && month < 1200) {
      month++;
      var interest = balance * i;
      var pay = base + extra + (month === lumpMonth ? lump : 0);
      var principalPaid = pay - interest;
      if (principalPaid >= balance) { principalPaid = balance; pay = balance + interest; }
      if (principalPaid < 0) { /* payment does not cover interest: stop, flag it */
        return { payment: base, months: month, totalInterest: totalInterest,
                 rows: rows, yearly: yearly, neverPaysOff: true, endBalance: balance };
      }
      balance -= principalPaid;
      totalInterest += interest; yInterest += interest; yPrincipal += principalPaid;
      rows.push({ month: month, payment: pay, interest: interest,
                  principal: principalPaid, balance: Math.max(balance, 0) });
      if (month % 12 === 0 || balance <= 0.005) {
        yearly.push({ year: Math.ceil(month / 12), interest: yInterest,
                      principal: yPrincipal, balance: Math.max(balance, 0) });
        yInterest = 0; yPrincipal = 0;
      }
    }
    return { payment: base, months: month, totalInterest: totalInterest,
             rows: rows, yearly: yearly, neverPaysOff: false, endBalance: 0 };
  }

  function payoffDate(months, from) {
    var d = from ? new Date(from.getTime()) : new Date();
    d.setMonth(d.getMonth() + months);
    return d;
  }

  /* ---------- 1. Cap rate & rental yield ---------- */
  function capRateYield(o) {
    var price = clampMin(o.price, 0);
    var annualRent = o.rentPeriod === "weekly" ? clampMin(o.rent, 0) * 52
                                                : clampMin(o.rent, 0) * 12;
    var collected = annualRent * (1 - clampMin(o.vacancyPct, 0) / 100);
    var management = collected * clampMin(o.managementPct, 0) / 100;
    var fixed = clampMin(o.taxYearly, 0) + clampMin(o.insuranceYearly, 0) +
                clampMin(o.maintenanceYearly, 0);
    var noi = collected - management - fixed;
    return {
      annualRent: annualRent, collected: collected, management: management,
      fixedExpenses: fixed, noi: noi,
      grossYieldPct: safeDiv(annualRent, price) * 100,
      netYieldPct: safeDiv(noi, price) * 100,
      capRatePct: safeDiv(noi, price) * 100
    };
  }

  /* ---------- 2. Commission ---------- */
  function commission(o) {
    var price = clampMin(o.price, 0);
    var total = price * clampMin(o.commissionPct, 0) / 100;
    var sellerSide = total * clampMin(o.sellerSharePct, 0) / 100;
    var buyerSide = total - sellerSide;
    var yourSide = o.yourSide === "buyer" ? buyerSide : sellerSide;
    var agentNet = yourSide * clampMin(o.agentSplitPct, 0) / 100 - clampMin(o.fees, 0);
    return { total: total, sellerSide: sellerSide, buyerSide: buyerSide,
             yourSide: yourSide, agentNet: agentNet,
             brokerKeeps: yourSide - clampMin(o.fees, 0) - agentNet,
             sellerNet: price - total };
  }

  /* ---------- 4. Rent vs buy ---------- */
  function rentVsBuy(o) {
    var price = clampMin(o.price, 0);
    var down = price * clampMin(o.downPct, 0) / 100;
    var loan = price - down;
    var pay = mortgagePayment(loan, o.ratePct, o.termYears);
    var buyingCosts = price * clampMin(o.buyingCostsPct, 0) / 100;
    var horizon = Math.max(1, Math.round(num(o.yearsStaying) || 1));
    var maxYears = Math.max(horizon, 30);
    var balance = loan, i = monthlyRate(o.ratePct);
    var buyPaid = down + buyingCosts, rentPaid = 0, rent = clampMin(o.monthlyRent, 0);
    var breakEvenYear = 0, atHorizon = null;
    for (var y = 1; y <= maxYears; y++) {
      var homeValue = price * Math.pow(1 + num(o.appreciationPct) / 100, y);
      var runningYear = homeValue * (clampMin(o.taxPct, 0) + clampMin(o.insurancePct, 0) +
                                     clampMin(o.maintenancePct, 0)) / 100;
      for (var m = 0; m < 12; m++) {
        var interest = balance * i;
        var principalPaid = Math.min(Math.max(pay - interest, 0), balance);
        var actualPay = balance > 0 ? principalPaid + interest : 0;
        balance = Math.max(balance - principalPaid, 0);
        buyPaid += actualPay + runningYear / 12;
      }
      rentPaid += rent * 12;
      rent *= 1 + num(o.rentIncreasePct) / 100;
      var sellingCosts = homeValue * clampMin(o.sellingCostsPct, 0) / 100;
      var equityBack = homeValue - balance - sellingCosts;
      var netBuyCost = buyPaid - equityBack;
      if (!breakEvenYear && netBuyCost < rentPaid) breakEvenYear = y;
      if (y === horizon) {
        atHorizon = { netBuyCost: netBuyCost, rentCost: rentPaid,
                      homeValue: homeValue, balance: balance, equity: equityBack,
                      difference: rentPaid - netBuyCost };
      }
    }
    atHorizon.monthlyPayment = pay; atHorizon.downPayment = down;
    atHorizon.breakEvenYear = breakEvenYear;
    return atHorizon;
  }

  /* ---------- 5. Rental property ---------- */
  function rentalProperty(o) {
    var price = clampMin(o.price, 0);
    var down = price * clampMin(o.downPct, 0) / 100;
    var closing = price * clampMin(o.closingCostsPct, 0) / 100;
    var loan = price - down;
    var pay = mortgagePayment(loan, o.ratePct, o.termYears);
    var rent = clampMin(o.monthlyRent, 0);
    var vacancy = clampMin(o.vacancyPct, 0) / 100;
    var mgmtPct = clampMin(o.managementPct, 0) / 100;
    var collected = rent * (1 - vacancy);
    var management = collected * mgmtPct;
    var fixedMonthly = (clampMin(o.taxYearly, 0) + clampMin(o.insuranceYearly, 0) +
                        clampMin(o.maintenanceYearly, 0)) / 12 + clampMin(o.hoaMonthly, 0);
    var noiMonthly = collected - management - fixedMonthly;
    var cashFlow = noiMonthly - pay;
    var cashInvested = down + closing;
    var breakEvenRent = safeDiv(fixedMonthly + pay, (1 - vacancy) * (1 - mgmtPct));
    return {
      downPayment: down, loan: loan, monthlyPayment: pay, collected: collected,
      management: management, fixedMonthly: fixedMonthly,
      noiYearly: noiMonthly * 12, cashFlowMonthly: cashFlow,
      cashFlowYearly: cashFlow * 12, cashInvested: cashInvested,
      cashOnCashPct: safeDiv(cashFlow * 12, cashInvested) * 100,
      capRatePct: safeDiv(noiMonthly * 12, price) * 100,
      breakEvenRent: breakEvenRent,
      onePercentPct: safeDiv(rent, price) * 100
    };
  }

  /* ---------- 6. Refinance break-even ---------- */
  function refinance(o) {
    var balance = clampMin(o.balance, 0);
    var currentPayment = num(o.currentPayment) > 0
      ? num(o.currentPayment)
      : mortgagePayment(balance, o.currentRatePct, o.remainingYears);
    var newPayment = mortgagePayment(balance, o.newRatePct, o.newTermYears);
    var costs = clampMin(o.costs, 0) + clampMin(o.penalty, 0);
    var saving = currentPayment - newPayment;
    var years = Math.max(0, num(o.yearsKeep));
    return {
      currentPayment: currentPayment, newPayment: newPayment,
      monthlySaving: saving, totalCosts: costs,
      breakEvenMonths: saving > 0 ? costs / saving : 0,
      neverBreaksEven: saving <= 0,
      totalSaving: saving * 12 * years - costs
    };
  }

  /* ---------- 7. Property tax (2 modes) ---------- */
  function propertyTax(o) {
    var assessed = Math.max(clampMin(o.homeValue, 0) *
                            clampMin(o.assessedPct, 0) / 100 - clampMin(o.exemption, 0), 0);
    var yearly = assessed * clampMin(o.taxRatePct, 0) / 100;
    return { assessedValue: assessed, yearlyTax: yearly, monthlyTax: yearly / 12,
             effectiveRatePct: safeDiv(yearly, clampMin(o.homeValue, 0)) * 100 };
  }
  function capitalGainsTax(o) {
    var gain = num(o.sellingPrice) - clampMin(o.sellingCosts, 0) -
               clampMin(o.purchasePrice, 0) - clampMin(o.buyingCosts, 0) -
               clampMin(o.improvements, 0);
    var tax = Math.max(gain, 0) * clampMin(o.taxRatePct, 0) / 100;
    return { gain: gain, tax: tax,
             netProceeds: num(o.sellingPrice) - clampMin(o.sellingCosts, 0) - tax };
  }

  /* ---------- Mortgage hub ---------- */
  function mortgageHub(o) {
    var price = clampMin(o.homePrice, 0);
    var down = price * clampMin(o.downPct, 0) / 100;
    var loan = price - down;
    var pi = mortgagePayment(loan, o.ratePct, o.termYears, o.compoundingPerYear);
    var extras = (clampMin(o.taxYearly, 0) + clampMin(o.insuranceYearly, 0)) / 12 +
                 clampMin(o.hoaMonthly, 0);
    var sim = amortize(loan, o.ratePct, o.termYears,
                       { biweekly: !!o.biweekly, compoundingPerYear: o.compoundingPerYear });
    return { downPayment: down, loan: loan, principalInterest: pi,
             extrasMonthly: extras, totalMonthly: pi + extras,
             biweeklyPayment: pi / 2, totalInterest: sim.totalInterest,
             months: sim.months };
  }

  var api = { SITE: SITE, num: num, safeDiv: safeDiv, monthlyRate: monthlyRate,
    mortgagePayment: mortgagePayment, amortize: amortize, payoffDate: payoffDate,
    capRateYield: capRateYield, commission: commission, rentVsBuy: rentVsBuy,
    rentalProperty: rentalProperty, refinance: refinance,
    propertyTax: propertyTax, capitalGainsTax: capitalGainsTax,
    mortgageHub: mortgageHub };

  /* ================= Browser wiring (skipped in Node) ================= */
  if (typeof document === "undefined") return api;

  var SYMBOLS = { USD: "$", GBP: "£", EUR: "€", AED: "AED ", PKR: "Rs ",
                  INR: "₹", AUD: "A$", CAD: "C$" };
  var symbol = "$";

  function fmt(v, decimals) {
    if (!isFinite(v)) v = 0;
    var d = decimals === undefined ? 0 : decimals;
    var sign = v < 0 ? "-" : "";
    return sign + symbol + Math.abs(v).toLocaleString("en-US",
      { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function pct(v, d) {
    if (!isFinite(v)) v = 0;
    return v.toFixed(d === undefined ? 2 : d) + "%";
  }
  function val(id) { var el = document.getElementById(id); return el ? num(el.value) : 0; }
  function str(id) { var el = document.getElementById(id); return el ? el.value : ""; }
  function checked(id) { var el = document.getElementById(id); return !!(el && el.checked); }
  function set(id, text) { var el = document.getElementById(id); if (el) el.textContent = text; }
  function verdict(text, cls) {
    var el = document.getElementById("verdict");
    if (el) { el.textContent = text; el.className = "verdict " + (cls || ""); }
  }
  function yearsMonths(months) {
    var y = Math.floor(months / 12), m = months % 12;
    if (y === 0) return m + (m === 1 ? " month" : " months");
    return y + (y === 1 ? " year" : " years") + (m ? " " + m + (m === 1 ? " month" : " months") : "");
  }
  function monthYear(d) {
    return d.toLocaleDateString("en-GB", { month: "long", year: "numeric" });
  }

  var mode = {}; /* per-tool tab mode */

  var tools = {
    "cap-rate": function () {
      var r = capRateYield({ price: val("f-price"), rent: val("f-rent"),
        rentPeriod: str("f-rent-period"), vacancyPct: val("f-vacancy"),
        managementPct: val("f-management"), taxYearly: val("f-tax"),
        insuranceYearly: val("f-insurance"), maintenanceYearly: val("f-maintenance") });
      set("r-cap", pct(r.capRatePct)); set("r-gross", pct(r.grossYieldPct));
      set("r-net", pct(r.netYieldPct)); set("r-noi", fmt(r.noi));
      set("r-rent-year", fmt(r.annualRent)); set("r-expenses", fmt(r.management + r.fixedExpenses));
      var main = mode["cap-rate"] === "yield" ? r.netYieldPct : r.capRatePct;
      var label = mode["cap-rate"] === "yield" ? "net rental yield" : "cap rate";
      if (val("f-price") <= 0) verdict("Enter a property price to see your " + label + ".", "warn");
      else if (main < 4) verdict("General guidance: a " + label + " under 4% is low — the price is high compared with the rent.", "warn");
      else if (main < 7) verdict("General guidance: a " + label + " of 4–7% is in the average range for many markets.", "good");
      else verdict("General guidance: a " + label + " above 7% is strong — check the expenses are realistic before you buy.", "good");
    },
    "commission": function () {
      var r = commission({ price: val("f-price"), commissionPct: val("f-rate"),
        sellerSharePct: val("f-seller-share"), yourSide: str("f-your-side"),
        agentSplitPct: val("f-agent-split"), fees: val("f-fees") });
      set("r-total", fmt(r.total)); set("r-seller-side", fmt(r.sellerSide));
      set("r-buyer-side", fmt(r.buyerSide)); set("r-seller-net", fmt(r.sellerNet));
      set("r-agent-net", fmt(r.agentNet)); set("r-broker", fmt(r.brokerKeeps));
      verdict("The seller keeps " + fmt(r.sellerNet) + " after commission, before any loan payoff or other selling costs.", "");
    },
    "payoff": function () {
      var compounding = parseInt(str("f-compounding"), 10) || 12;
      var base = amortize(val("f-loan"), val("f-rate"), val("f-term"),
                          { compoundingPerYear: compounding });
      var fast = amortize(val("f-loan"), val("f-rate"), val("f-term"), {
        extraMonthly: val("f-extra"), lumpSum: val("f-lump"), lumpMonth: val("f-lump-month"),
        biweekly: checked("f-biweekly"), compoundingPerYear: compounding });
      set("r-payment", fmt(base.payment, 2));
      set("r-payoff-date", monthYear(payoffDate(fast.months)));
      set("r-time", yearsMonths(fast.months));
      set("r-interest", fmt(fast.totalInterest));
      set("r-interest-saved", fmt(Math.max(base.totalInterest - fast.totalInterest, 0)));
      set("r-time-saved", yearsMonths(Math.max(base.months - fast.months, 0)));
      if (fast.neverPaysOff) verdict("Your payment does not cover the monthly interest, so the loan would never be paid off. Increase the payment or check the rate.", "bad");
      else if (base.months - fast.months > 0)
        verdict("With these extra payments (overpayments) you are mortgage-free in " +
                monthYear(payoffDate(fast.months)) + " and save " +
                fmt(Math.max(base.totalInterest - fast.totalInterest, 0)) + " in interest.", "good");
      else verdict("Add an extra monthly payment, a lump sum, or switch on biweekly payments to see how much sooner you can be mortgage-free.", "");
      var yb = document.getElementById("schedule-yearly");
      if (yb) yb.innerHTML = fast.yearly.map(function (r) {
        return "<tr><td>" + r.year + "</td><td>" + fmt(r.principal) + "</td><td>" +
               fmt(r.interest) + "</td><td>" + fmt(r.balance) + "</td></tr>";
      }).join("");
      var mb = document.getElementById("schedule-monthly");
      if (mb) mb.innerHTML = fast.rows.map(function (r) {
        return "<tr><td>" + r.month + "</td><td>" + fmt(r.payment, 2) + "</td><td>" +
               fmt(r.principal, 2) + "</td><td>" + fmt(r.interest, 2) + "</td><td>" +
               fmt(r.balance, 2) + "</td></tr>";
      }).join("");
    },
    "rent-vs-buy": function () {
      var r = rentVsBuy({ price: val("f-price"), downPct: val("f-down"),
        ratePct: val("f-rate"), termYears: val("f-term"), monthlyRent: val("f-rent"),
        rentIncreasePct: val("f-rent-increase"), appreciationPct: val("f-appreciation"),
        yearsStaying: val("f-years"), taxPct: val("f-tax"), insurancePct: val("f-insurance"),
        maintenancePct: val("f-maintenance"), buyingCostsPct: val("f-buying-costs"),
        sellingCostsPct: val("f-selling-costs") });
      set("r-buy-cost", fmt(r.netBuyCost)); set("r-rent-cost", fmt(r.rentCost));
      set("r-payment", fmt(r.monthlyPayment, 2)); set("r-down", fmt(r.downPayment));
      set("r-equity", fmt(r.equity));
      set("r-breakeven", r.breakEvenYear ? "Year " + r.breakEvenYear : "After 30 years");
      var years = Math.max(1, Math.round(val("f-years") || 1));
      if (r.difference > 0)
        verdict("Over " + years + " years, buying comes out about " + fmt(r.difference) +
                " cheaper than renting in this estimate.", "good");
      else
        verdict("Over " + years + " years, renting comes out about " + fmt(-r.difference) +
                " cheaper than buying in this estimate.", "warn");
    },
    "rental": function () {
      var r = rentalProperty({ price: val("f-price"), downPct: val("f-down"),
        closingCostsPct: val("f-closing"), ratePct: val("f-rate"), termYears: val("f-term"),
        monthlyRent: val("f-rent"), vacancyPct: val("f-vacancy"),
        managementPct: val("f-management"), taxYearly: val("f-tax"),
        insuranceYearly: val("f-insurance"), maintenanceYearly: val("f-maintenance"),
        hoaMonthly: val("f-hoa") });
      set("r-cashflow", fmt(r.cashFlowMonthly, 2));
      set("r-coc", pct(r.cashOnCashPct)); set("r-cap", pct(r.capRatePct));
      set("r-payment", fmt(r.monthlyPayment, 2)); set("r-invested", fmt(r.cashInvested));
      set("r-breakeven-rent", fmt(r.breakEvenRent, 2));
      var rule = r.onePercentPct >= 1
        ? "This property passes the 1% rule (rent is " + pct(r.onePercentPct) + " of the price)."
        : "This property does not pass the 1% rule (rent is " + pct(r.onePercentPct) + " of the price) — that rule is only a rough screen, not a decision.";
      if (r.cashFlowMonthly < 0)
        verdict("Negative cash flow: you would pay about " + fmt(-r.cashFlowMonthly, 2) +
                " a month from your own pocket. " + rule, "bad");
      else verdict("Positive cash flow of " + fmt(r.cashFlowMonthly, 2) + " a month before income tax. " + rule, "good");
    },
    "refinance": function () {
      var r = refinance({ balance: val("f-balance"), currentRatePct: val("f-current-rate"),
        remainingYears: val("f-remaining"), currentPayment: val("f-current-payment"),
        newRatePct: val("f-new-rate"), newTermYears: val("f-new-term"),
        costs: val("f-costs"), penalty: val("f-penalty"), yearsKeep: val("f-years-keep") });
      set("r-current", fmt(r.currentPayment, 2)); set("r-new", fmt(r.newPayment, 2));
      set("r-saving", fmt(r.monthlySaving, 2));
      set("r-breakeven", r.neverBreaksEven ? "Never" :
          Math.ceil(r.breakEvenMonths) + " months (" + yearsMonths(Math.ceil(r.breakEvenMonths)) + ")");
      set("r-total-saving", fmt(r.totalSaving)); set("r-costs", fmt(r.totalCosts));
      if (r.neverBreaksEven)
        verdict("The new payment is not lower, so this refinance (remortgage) never breaks even on monthly savings.", "bad");
      else if (r.totalSaving > 0)
        verdict("You break even after about " + Math.ceil(r.breakEvenMonths) +
                " months. If you keep the new loan for " + Math.max(0, val("f-years-keep")) +
                " years, you save about " + fmt(r.totalSaving) + " after costs.", "good");
      else
        verdict("You break even after about " + Math.ceil(r.breakEvenMonths) +
                " months, but if you move or repay before then, the costs are not recovered.", "warn");
    },
    "property-tax": function () {
      if (mode["property-tax"] === "gains") {
        var g = capitalGainsTax({ purchasePrice: val("g-purchase"),
          sellingPrice: val("g-selling"), buyingCosts: val("g-buying-costs"),
          sellingCosts: val("g-selling-costs"), improvements: val("g-improvements"),
          taxRatePct: val("g-rate") });
        set("r-gain", fmt(g.gain)); set("r-gains-tax", fmt(g.tax));
        set("r-net-proceeds", fmt(g.netProceeds));
        verdict(g.gain <= 0
          ? "There is no taxable gain in these numbers, so the estimated capital gains tax is " + fmt(0) + "."
          : "Estimated capital gains tax is " + fmt(g.tax) + ". Your actual rate depends on your country, income and how long you owned the property — this is an estimate, not tax advice.",
          g.gain <= 0 ? "" : "warn");
      } else {
        var t = propertyTax({ homeValue: val("f-value"), assessedPct: val("f-assessed"),
          exemption: val("f-exemption"), taxRatePct: val("f-rate") });
        set("r-yearly", fmt(t.yearlyTax, 2)); set("r-monthly", fmt(t.monthlyTax, 2));
        set("r-assessed", fmt(t.assessedValue)); set("r-effective", pct(t.effectiveRatePct));
        verdict("Estimated property tax is " + fmt(t.yearlyTax, 2) + " a year (" +
                fmt(t.monthlyTax, 2) + " a month). Rates vary by city and country — enter your local rate for a better estimate. This is an estimate, not tax advice.", "");
      }
    },
    "mortgage": function () {
      var r = mortgageHub({ homePrice: val("f-price"), downPct: val("f-down"),
        ratePct: val("f-rate"), termYears: val("f-term"),
        taxYearly: val("f-tax"), insuranceYearly: val("f-insurance"),
        hoaMonthly: val("f-hoa"), biweekly: checked("f-biweekly"),
        compoundingPerYear: parseInt(str("f-compounding"), 10) || 12 });
      set("r-total", fmt(r.totalMonthly, 2)); set("r-pi", fmt(r.principalInterest, 2));
      set("r-extras", fmt(r.extrasMonthly, 2)); set("r-loan", fmt(r.loan));
      set("r-down", fmt(r.downPayment)); set("r-interest", fmt(r.totalInterest));
      set("r-biweekly", fmt(r.biweeklyPayment, 2));
      verdict(checked("f-biweekly")
        ? "Paying " + fmt(r.biweeklyPayment, 2) + " every two weeks makes one extra payment a year and clears the loan sooner — see the Mortgage Payoff Calculator for the exact date."
        : "Your monthly payment is " + fmt(r.totalMonthly, 2) + ". Switch on biweekly payments or try the Mortgage Payoff Calculator to see how extra payments (overpayments) shorten the loan.", "");
    }
  };

  function init() {
    /* theme */
    var btn = document.getElementById("theme-toggle");
    function paintBtn() {
      if (btn) btn.textContent =
        document.documentElement.getAttribute("data-theme") === "dark" ? "☀ Light" : "☾ Dark";
    }
    paintBtn();
    if (btn) btn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("cfh-theme", next); } catch (e) {}
      paintBtn();
    });

    /* homepage search */
    var search = document.getElementById("tool-search");
    if (search) {
      search.addEventListener("input", function () {
        var q = search.value.trim().toLowerCase(), visible = 0;
        document.querySelectorAll("[data-search]").forEach(function (card) {
          var show = !q || card.getAttribute("data-search").toLowerCase().indexOf(q) !== -1;
          card.style.display = show ? "" : "none";
          if (show) visible++;
        });
        document.querySelectorAll("[data-cat]").forEach(function (sec) {
          var any = sec.querySelectorAll('[data-search]:not([style*="none"])').length > 0;
          sec.style.display = any ? "" : "none";
        });
        var none = document.getElementById("no-results");
        if (none) none.style.display = visible ? "none" : "block";
      });
    }

    /* calculator pages */
    var tool = document.body.getAttribute("data-tool");
    if (!tool || !tools[tool]) return;
    var cur = document.getElementById("currency");
    function applyCurrency() { symbol = SYMBOLS[cur ? cur.value : "USD"] || "$"; }
    applyCurrency();

    document.querySelectorAll(".tabs [data-mode]").forEach(function (tab) {
      if (tab.getAttribute("aria-selected") === "true")
        mode[tool] = tab.getAttribute("data-mode");
      tab.addEventListener("click", function () {
        document.querySelectorAll(".tabs [data-mode]").forEach(function (t) {
          t.setAttribute("aria-selected", t === tab ? "true" : "false");
        });
        mode[tool] = tab.getAttribute("data-mode");
        document.querySelectorAll("[data-mode-panel]").forEach(function (panel) {
          panel.style.display =
            panel.getAttribute("data-mode-panel") === mode[tool] ? "" : "none";
        });
        tools[tool]();
      });
    });

    var form = document.getElementById("calc-form");
    if (form) {
      form.addEventListener("input", function () { applyCurrency(); tools[tool](); });
      form.addEventListener("change", function () { applyCurrency(); tools[tool](); });
      form.addEventListener("submit", function (e) { e.preventDefault(); });
    }
    tools[tool]();
  }

  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", init);
  else init();

  return api;
});
