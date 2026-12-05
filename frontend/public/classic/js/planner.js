/* Business Advisory: loan repayment planner, month-by-month money plan and lender comparison.
   Runs after the main page script and uses its inputs and finance engine. */
(function () {
  "use strict";
  /* Published "business loan" rates (% a year) as listed by the comparison site CreditMantri, December 2026.
     They are not offers: each lender sets its own rate after checking the borrower. [name, low, high, max tenure months, max loan Rs] */
  const SOURCE = "https://www.creditmantri.com/business-loan-interest-rates/";
  const LENDERS = [
    ["State Bank of India", 9.10, null, 180, 5e9], ["Bank of Baroda", 8.15, null, 120, 5e7], ["Punjab National Bank", 8.25, 15.65, 84, 2e7],
    ["Canara Bank", 9.25, 11.55, 120, 2e8], ["Union Bank of India", 9.40, 14.80, 120, 5e8], ["Indian Bank", 8.15, 16.55, 180, 2.5e8],
    ["Bank of India", 9.35, null, 84, 5e7], ["Kotak Mahindra Bank", 9.50, 30.50, null, null], ["HDFC Bank", 10.75, 22.50, 48, 7.5e6],
    ["Axis Bank", 10.99, null, 60, 7.5e6], ["Shriram Finance (NBFC)", 10.00, null, 84, 1e8], ["Tata Capital (NBFC)", 12.00, null, null, null],
    ["Bajaj Finance (NBFC)", 14.00, 23.00, null, null], ["Aye Finance (NBFC)", 22.00, null, null, null]
  ];
  const el = id => document.getElementById(id);
  let showAll = false, rows = [];

  const emiFor = (p, annual, n) => { if (p <= 0 || n <= 0) return 0; const r = annual / 1200; return r ? p * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : p / n; };

  /** Month-by-month: EMI is paid first; a chosen share of profit can repay faster; part of the rest is saved. */
  function simulate(o) {
    const r = o.rate / 1200, hold = Math.min(o.hold, o.months - 1), emi = emiFor(o.loan, o.rate, o.months - hold);
    const reserveGoal = 3 * o.cost, list = [];
    let bal = o.loan, reserve = 0, interestTotal = 0, paid = 0, short = 0;
    for (let m = 1; m <= 360 && bal > 0.5; m++) {
      const interest = bal * r, due = Math.min(m <= hold ? interest : emi, bal + interest);
      const profit = Math.max(0, o.profit);
      let pay = m <= hold ? due : Math.max(due, profit * o.share);
      pay = Math.min(pay, profit, bal + interest);
      if (pay < due - 0.5) short++;
      if (pay <= interest + 0.5 && m > hold) return { emi, never: true, list, interestTotal, paid, short };
      bal = Math.max(0, bal + interest - pay);
      interestTotal += interest; paid += pay;
      const left = Math.max(0, profit - pay);
      const save = reserve < reserveGoal ? Math.min(left * 0.4, reserveGoal - reserve) : 0;
      reserve += save;
      list.push({ m, profit: o.profit, emi: Math.min(pay, due), extra: Math.max(0, pay - due), save, keep: left - save, bal });
    }
    return { emi, never: bal > 0.5, months: list.length, list, interestTotal, paid, short, reserve };
  }

  const years = m => m < 12 ? m + (m === 1 ? " month" : " months") : Math.floor(m / 12) + " yr" + (m % 12 ? " " + (m % 12) + " mo" : "");

  function build() {
    const box = el("loanPlanner");
    if (!box || box.dataset.built) return;
    box.dataset.built = "1";
    box.innerHTML = `
      <h3 class="pl-h">Loan repayment planner</h3>
      <p class="note">See how many months it takes to pay the loan back from your business profit, and where each month's profit can go.</p>
      <div class="grid g4 pl-controls">
        <div class="field"><label for="plLoan">Loan amount (₹)</label><input type="number" id="plLoan" min="0" step="5000" placeholder="Auto"></div>
        <div class="field"><label for="plRate">Interest rate (% a year)</label><input type="number" id="plRate" min="0" max="36" step="0.05"></div>
        <div class="field"><label for="plMonths">Loan term (months)</label><select id="plMonths">${[12, 24, 36, 48, 60, 72, 84, 120, 180].map(n => `<option value="${n}">${n} months</option>`).join("")}</select></div>
        <div class="field"><label for="plHold">Interest-only start</label><select id="plHold"><option value="0">None</option><option value="3">First 3 months</option><option value="6">First 6 months</option><option value="12">First 12 months</option></select></div>
      </div>
      <div class="slider"><div class="top"><label for="plShare">Share of monthly profit put into the loan</label><span class="val" id="plShareVal"></span></div>
        <input type="range" id="plShare" min="0" max="100" step="5" value="50"></div>
      <div class="metrics" id="plCards"></div>
      <div id="plAdvice" class="disclaimer"></div>
      <h4 class="pl-s">If business is better or worse</h4>
      <div class="scrollx"><table class="tbl"><thead><tr><th>Business month</th><th class="num">Profit a month</th><th class="num">Loan paid off in</th><th class="num">Total interest</th></tr></thead><tbody id="plScen"></tbody></table></div>
      <h4 class="pl-s">Your month-by-month money plan</h4>
      <p class="note">EMI first. Any extra share repays the loan sooner. 40% of what remains builds an emergency fund until it covers 3 months of costs; the rest is yours. Assumes the same profit every month.</p>
      <div class="scrollx pl-table"><table class="tbl"><thead><tr><th>Month</th><th class="num">Profit</th><th class="num">EMI</th><th class="num">Extra repayment</th><th class="num">Emergency saving</th><th class="num">Left for you</th><th class="num">Loan left</th></tr></thead><tbody id="plRows"></tbody></table></div>
      <div class="pl-btns no-print"><button type="button" class="btn btn-ghost btn-sm" id="plMore"></button><button type="button" class="btn btn-ghost btn-sm" id="plCsv">Download plan (CSV)</button></div>
      <h4 class="pl-s">Banks and lenders you could approach</h4>
      <p class="note">Published business-loan rates as listed by <a href="${SOURCE}" target="_blank" rel="noopener noreferrer">CreditMantri, December 2026</a>. These are not offers or approvals. Your rate depends on the bank's check of you and your business, so confirm it on the bank's own site or branch. Also ask about Mudra loans, your Regional Rural (Grameen) Bank, a cooperative bank, and government subsidy schemes.</p>
      <div class="scrollx"><table class="tbl"><thead><tr><th>Lender</th><th class="num">Rate a year</th><th class="num">EMI (lowest to highest)</th><th class="num">Interest at lowest</th><th></th></tr></thead><tbody id="plBanks"></tbody></table></div>`;
    el("plRate").value = +(LOAN_RATE * 100).toFixed(2);
    el("plMonths").value = String(LOAN_MONTHS);
    el("plRate").addEventListener("change", () => setTerms(parseFloat(el("plRate").value), LOAN_MONTHS));
    el("plMonths").addEventListener("change", () => setTerms(LOAN_RATE * 100, +el("plMonths").value));
    ["plLoan", "plHold", "plShare"].forEach(id => el(id).addEventListener("input", render));
    el("plMore").addEventListener("click", () => { showAll = !showAll; render(); });
    el("plCsv").addEventListener("click", csv);
    el("plBanks").addEventListener("click", e => {
      const b = e.target.closest("button[data-rate]");
      if (b) { setTerms(+b.dataset.rate, Math.min(LOAN_MONTHS, +b.dataset.max || LOAN_MONTHS)); toast("Planner now uses " + b.dataset.rate + "% (" + b.dataset.name + ")"); }
    });
  }

  /** Rate and term are shared with the rest of the analysis, so EMI, DSCR and the decision stay consistent. */
  function setTerms(rate, months) {
    if (!Number.isFinite(rate) || rate < 0 || rate > 36) { el("plRate").value = +(LOAN_RATE * 100).toFixed(2); return; }
    LOAN_RATE = rate / 100; LOAN_MONTHS = months;
    el("plRate").value = +rate.toFixed(2); el("plMonths").value = String(months);
    try { localStorage.setItem("gm_loan_terms", JSON.stringify({ rate, months })); } catch (_) {}
    recalc();
  }

  function render() {
    build();
    if (!el("plCards")) return;
    const inp = readInputs(), st = currentStress(), e = computeEngine(inp, st.pd, st.ci);
    const typed = parseFloat(el("plLoan").value);
    const loan = Number.isFinite(typed) && typed >= 0 ? typed : e.loanNeed;
    el("plLoan").placeholder = "Auto: " + Math.round(e.loanNeed);
    const share = +el("plShare").value / 100;
    const base = { loan, rate: LOAN_RATE * 100, months: LOAN_MONTHS, hold: +el("plHold").value, share, profit: e.netSurplus, cost: e.monthlyCost };
    el("plShareVal").textContent = Math.round(share * 100) + "%";
    const s = simulate(base);
    rows = s.list;
    const card = (label, value, note, tone) => `<div class="metric ${tone}"><div class="k">${label}</div><div class="v">${value}</div><div class="note">${note}</div></div>`;
    const missed = loan > 0 && s.short > 0;              // profit smaller than the EMI
    const payoff = loan <= 0 ? "No loan" : s.never ? "Not repaid" : missed ? "EMI too high" : years(s.months);
    el("plCards").innerHTML =
      card("Loan paid off in", payoff, s.never || missed ? "Profit is too low" : loan > 0 ? s.months + (s.months === 1 ? " monthly payment" : " monthly payments") : "Your capital covers the project", s.never || missed ? "accent-red" : "accent-green") +
      card("Monthly EMI", inr(s.emi), LOAN_MONTHS + " months at " + +(LOAN_RATE * 100).toFixed(2) + "%", "accent-navy") +
      card("Total interest", s.never || missed ? "-" : inr(s.interestTotal), s.never || missed ? "" : "You repay " + inr(s.paid) + " in all", "accent-amber") +
      card("Monthly profit", inr(e.netSurplus), "From your figures and stress sliders", e.netSurplus > 0 ? "accent-green" : "accent-red");

    let advice;
    if (loan <= 0) advice = "You do not need a loan for this project cost.";
    else if (e.netSurplus <= 0) advice = "The business makes no profit with these figures, so the loan cannot be repaid from it. Raise the price or volume, or cut daily costs, before borrowing.";
    else if (e.netSurplus < s.emi) advice = "Profit (" + inr(e.netSurplus) + ") is less than the EMI (" + inr(s.emi) + "). Borrow less, choose a longer term, or improve profit first.";
    else {
      const slow = simulate(Object.assign({}, base, { share: 0 })), saved = slow.interestTotal - s.interestTotal;
      advice = "EMI takes " + Math.round(s.emi / e.netSurplus * 100) + "% of your profit. " + (!s.never && saved > 500 ? "Putting " + Math.round(share * 100) + "% of profit into the loan closes it " + years(Math.max(0, slow.months - s.months)) + " sooner and saves about " + inr(saved) + " in interest. Ask the bank whether early repayment has a fee." : "Move the slider up to see how paying extra shortens the loan.");
    }
    el("plAdvice").textContent = advice;

    el("plScen").innerHTML = [["Good (sales 10% higher)", 10], ["Normal", 0], ["Weak (sales 15% lower)", -15], ["Bad (sales 30% lower)", -30]].map(([name, d]) => {
      const x = computeEngine(inp, st.pd + d, st.ci), r = simulate(Object.assign({}, base, { profit: x.netSurplus }));
      const when = loan <= 0 ? "No loan" : r.never ? "Cannot repay" : r.short ? "Profit is below the EMI" : years(r.months);
      return `<tr><td><b>${name}</b></td><td class="num">${inr(x.netSurplus)}</td><td class="num">${when}</td><td class="num">${r.never || r.short || loan <= 0 ? "-" : inr(r.interestTotal)}</td></tr>`;
    }).join("");

    const view = showAll ? rows : rows.slice(0, 12);
    el("plRows").innerHTML = view.length ? view.map(r => `<tr><td>${r.m}</td>${[r.profit, r.emi, r.extra, r.save, r.keep, r.bal].map(v => `<td class="num">${inr(v)}</td>`).join("")}</tr>`).join("")
      : `<tr><td colspan="7">${loan <= 0 ? "No loan to repay." : "No repayment plan is possible with this profit."}</td></tr>`;
    el("plMore").hidden = rows.length <= 12;
    el("plMore").textContent = showAll ? "Show first 12 months" : "Show all " + rows.length + " months";

    el("plBanks").innerHTML = LENDERS.map(([name, low, high, max, cap]) => {
      const n = Math.min(LOAN_MONTHS, max || LOAN_MONTHS), a = emiFor(loan, low, n), b = high ? emiFor(loan, high, n) : null;
      const notes = (n < LOAN_MONTHS ? "Max term " + n + " months. " : "") + (cap && loan > cap ? "Loan is above its listed limit." : "");
      return `<tr><td><b>${esc(name)}</b>${notes ? `<div class="note">${notes}</div>` : ""}<a class="note" style="display:block" target="_blank" rel="noopener noreferrer" href="https://www.google.com/search?q=${encodeURIComponent(name + " MSME business loan interest rate official")}">Check with the lender ↗</a></td>
        <td class="num">${low.toFixed(2)}%${high ? " – " + high.toFixed(2) + "%" : " onwards"}</td><td class="num">${inr(a)}${b ? " – " + inr(b) : "+"}</td><td class="num">${inr(Math.max(0, a * n - loan))}</td>
        <td class="num"><button type="button" class="btn btn-ghost btn-sm" data-rate="${low}" data-max="${n}" data-name="${esc(name)}">Use rate</button></td></tr>`;
    }).join("");
  }

  function csv() {
    const text = "Month,Profit,EMI,Extra repayment,Emergency saving,Left for you,Loan left\r\n" +
      rows.map(r => [r.m, r.profit, r.emi, r.extra, r.save, r.keep, r.bal].map(v => Math.round(v)).join(",")).join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    a.download = "grammind-repayment-plan.csv";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  try {
    const t = JSON.parse(localStorage.getItem("gm_loan_terms") || "null");
    if (t && t.rate >= 0 && t.rate <= 36 && t.months >= 12 && t.months <= 180) { LOAN_RATE = t.rate / 100; LOAN_MONTHS = t.months; }
  } catch (_) {}
  window.renderLoanPlanner = render;
})();
