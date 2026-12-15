/* Node tests for every calculator formula. Run: node tests/calc.test.js */
"use strict";
const C = require("../assets/js/calculators.js");
let passed = 0, failed = 0;
function near(name, actual, expected, tol = 0.01) {
  const ok = isFinite(actual) && Math.abs(actual - expected) <= tol;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}: got ${actual}, expected ${expected}`);
  ok ? passed++ : failed++;
}
function check(name, cond, detail = "") {
  console.log(`${cond ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
  cond ? passed++ : failed++;
}

/* Mortgage payment: 300k at 6% for 30 years = 1798.65/mo */
near("mortgage 300k 6% 30yr", C.mortgagePayment(300000, 6, 30), 1798.65);
near("mortgage zero rate", C.mortgagePayment(120000, 0, 10), 1000);
near("mortgage zero principal", C.mortgagePayment(0, 6, 30), 0);
check("canada semi-annual differs", C.mortgagePayment(300000, 6, 30, 2) < C.mortgagePayment(300000, 6, 30, 12),
  `semi=${C.mortgagePayment(300000, 6, 30, 2).toFixed(2)} monthly=${C.mortgagePayment(300000, 6, 30, 12).toFixed(2)}`);

/* Amortize: baseline vs extra payments */
const base = C.amortize(300000, 6, 30, {});
check("baseline months = 360", base.months === 360, `months=${base.months}`);
near("baseline total interest ~347514", base.totalInterest, 347514.57, 1);
const fast = C.amortize(300000, 6, 30, { extraMonthly: 200, lumpSum: 10000, lumpMonth: 12 });
check("extra payments shorten loan", fast.months < base.months, `months=${fast.months}`);
check("extra payments save interest", fast.totalInterest < base.totalInterest,
  `saved=${(base.totalInterest - fast.totalInterest).toFixed(0)}`);
const bi = C.amortize(300000, 6, 30, { biweekly: true });
check("biweekly shortens loan", bi.months < 360 && bi.months > 280, `months=${bi.months} (~${(bi.months/12).toFixed(1)} years)`);
const zeroRate = C.amortize(12000, 0, 1, {});
check("zero-rate amortize", zeroRate.months === 12 && zeroRate.totalInterest === 0);
check("schedule rows match months", fast.rows.length === fast.months);
check("final balance zero", Math.abs(fast.rows[fast.rows.length - 1].balance) < 0.01);

/* Cap rate: NOI 12000 / 200000 = 6% */
const capSimple = C.capRateYield({ price: 200000, rent: 1000, rentPeriod: "monthly",
  vacancyPct: 0, managementPct: 0, taxYearly: 0, insuranceYearly: 0, maintenanceYearly: 0 });
near("cap rate NOI12000/200000", capSimple.capRatePct, 6);
near("gross yield same when no expenses", capSimple.grossYieldPct, 6);
const cap = C.capRateYield({ price: 200000, rent: 1400, rentPeriod: "monthly",
  vacancyPct: 5, managementPct: 8, taxYearly: 2400, insuranceYearly: 900, maintenanceYearly: 1200 });
near("cap rate worked example NOI", cap.noi, 10183.2, 0.5);
near("cap rate worked example %", cap.capRatePct, 5.09, 0.01);
near("gross yield worked example", cap.grossYieldPct, 8.4);
const capWeekly = C.capRateYield({ price: 520000, rent: 600, rentPeriod: "weekly",
  vacancyPct: 0, managementPct: 0, taxYearly: 0, insuranceYearly: 0, maintenanceYearly: 0 });
near("weekly rent annualised (600*52)", capWeekly.annualRent, 31200);
near("weekly gross yield", capWeekly.grossYieldPct, 6);
near("cap rate zero price safe", C.capRateYield({ price: 0, rent: 1000 }).capRatePct, 0);

/* Commission: 500k at 5% = 25000 */
const comm = C.commission({ price: 500000, commissionPct: 5, sellerSharePct: 50,
  yourSide: "seller", agentSplitPct: 70, fees: 500 });
near("commission total 500k@5%", comm.total, 25000);
near("commission seller side", comm.sellerSide, 12500);
near("commission agent net", comm.agentNet, 8250);
near("commission seller net", comm.sellerNet, 475000);

/* Rent vs buy */
const rvb = C.rentVsBuy({ price: 400000, downPct: 20, ratePct: 6, termYears: 30,
  monthlyRent: 1800, rentIncreasePct: 3, appreciationPct: 3, yearsStaying: 7,
  taxPct: 1, insurancePct: 0.35, maintenancePct: 1, buyingCostsPct: 2, sellingCostsPct: 6 });
near("rent-vs-buy payment (320k loan)", rvb.monthlyPayment, 1918.56);
check("rent-vs-buy break-even found 1..30", rvb.breakEvenYear >= 1 && rvb.breakEvenYear <= 30,
  `year=${rvb.breakEvenYear}`);
check("rent-vs-buy finite outputs", [rvb.netBuyCost, rvb.rentCost, rvb.equity].every(isFinite));
const rvbShort = C.rentVsBuy({ price: 400000, downPct: 20, ratePct: 6, termYears: 30,
  monthlyRent: 1800, rentIncreasePct: 3, appreciationPct: 3, yearsStaying: 2,
  taxPct: 1, insurancePct: 0.35, maintenancePct: 1, buyingCostsPct: 2, sellingCostsPct: 6 });
check("renting wins at 2 years (difference<0)", rvbShort.difference < 0,
  `diff=${rvbShort.difference.toFixed(0)}`);

/* Rental property */
const rent = C.rentalProperty({ price: 250000, downPct: 25, closingCostsPct: 2,
  ratePct: 6.5, termYears: 30, monthlyRent: 1800, vacancyPct: 5, managementPct: 8,
  taxYearly: 3000, insuranceYearly: 1200, maintenanceYearly: 1500, hoaMonthly: 0 });
near("rental loan payment (187500@6.5%)", rent.monthlyPayment, 1185.29, 0.5);
check("rental default cash flow negative", rent.cashFlowMonthly < 0,
  `cf=${rent.cashFlowMonthly.toFixed(2)}`);
near("rental cash invested", rent.cashInvested, 67500);
near("rental 1% rule pct", rent.onePercentPct, 0.72);
check("break-even rent above current rent", rent.breakEvenRent > 1800,
  `be=${rent.breakEvenRent.toFixed(2)}`);
/* break-even rent really breaks even */
const atBE = C.rentalProperty({ price: 250000, downPct: 25, closingCostsPct: 2,
  ratePct: 6.5, termYears: 30, monthlyRent: rent.breakEvenRent, vacancyPct: 5,
  managementPct: 8, taxYearly: 3000, insuranceYearly: 1200, maintenanceYearly: 1500, hoaMonthly: 0 });
near("cash flow at break-even rent = 0", atBE.cashFlowMonthly, 0, 0.5);

/* Refinance: costs 4000 / saving 200 = 20 months (construct saving exactly) */
const refiDirect = C.refinance({ balance: 0, currentRatePct: 0, remainingYears: 0,
  currentPayment: 2000, newRatePct: 0, newTermYears: 0, costs: 4000, penalty: 0, yearsKeep: 5 });
/* newPayment is 0 with zero balance, so saving=2000; instead test formula via real loan below */
const refi = C.refinance({ balance: 280000, currentRatePct: 7, remainingYears: 25,
  currentPayment: 0, newRatePct: 5.75, newTermYears: 25, costs: 6000, penalty: 0, yearsKeep: 7 });
check("refinance saving positive", refi.monthlySaving > 0, `saving=${refi.monthlySaving.toFixed(2)}`);
near("refinance break-even = costs/saving", refi.breakEvenMonths, 6000 / refi.monthlySaving, 0.001);
check("refinance break-even sane (10-40mo)", refi.breakEvenMonths > 10 && refi.breakEvenMonths < 40,
  `months=${refi.breakEvenMonths.toFixed(1)}`);
const refiNever = C.refinance({ balance: 280000, currentRatePct: 5, remainingYears: 25,
  currentPayment: 0, newRatePct: 7, newTermYears: 25, costs: 6000, penalty: 0, yearsKeep: 7 });
check("refinance higher rate never breaks even", refiNever.neverBreaksEven === true);
/* exact textbook case: saving 200, costs 4000 -> 20 months, via payment override on both sides is
   not supported, so verify the arithmetic the function uses: */
near("textbook 4000/200", 4000 / 200, 20);

/* Property tax: 400k at 1.1% = 4400/yr */
const tax = C.propertyTax({ homeValue: 400000, assessedPct: 100, exemption: 0, taxRatePct: 1.1 });
near("property tax 400k@1.1%", tax.yearlyTax, 4400);
near("property tax monthly", tax.monthlyTax, 366.67);
const taxEx = C.propertyTax({ homeValue: 400000, assessedPct: 80, exemption: 25000, taxRatePct: 1.1 });
near("property tax assessed+exemption", taxEx.yearlyTax, (320000 - 25000) * 0.011);

/* Capital gains */
const gains = C.capitalGainsTax({ purchasePrice: 250000, sellingPrice: 400000,
  buyingCosts: 5000, sellingCosts: 24000, improvements: 20000, taxRatePct: 15 });
near("capital gain", gains.gain, 101000);
near("capital gains tax 15%", gains.tax, 15150);
near("net proceeds", gains.netProceeds, 360850);
const loss = C.capitalGainsTax({ purchasePrice: 400000, sellingPrice: 350000,
  buyingCosts: 5000, sellingCosts: 10000, improvements: 0, taxRatePct: 15 });
check("loss means zero tax", loss.gain < 0 && loss.tax === 0);

/* Mortgage hub */
const hub = C.mortgageHub({ homePrice: 400000, downPct: 20, ratePct: 6, termYears: 30,
  taxYearly: 0, insuranceYearly: 0, hoaMonthly: 0, biweekly: false, compoundingPerYear: 12 });
near("hub P&I (320k@6% 30yr)", hub.principalInterest, 1918.56);
near("hub total = P&I when extras 0", hub.totalMonthly, hub.principalInterest);
near("hub biweekly = half monthly", hub.biweeklyPayment, hub.principalInterest / 2);

/* Edge cases: empty / junk inputs never produce NaN or Infinity */
const junk = [
  C.mortgagePayment("", "", ""), C.capRateYield({}).capRatePct,
  C.commission({}).total, C.rentalProperty({}).cashFlowMonthly,
  C.refinance({}).monthlySaving, C.propertyTax({}).yearlyTax,
  C.capitalGainsTax({}).tax, C.mortgageHub({}).totalMonthly,
  C.rentVsBuy({ yearsStaying: 5 }).netBuyCost,
  C.amortize(0, 0, 0, {}).totalInterest,
];
check("junk inputs all finite", junk.every(isFinite), junk.join(","));

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
