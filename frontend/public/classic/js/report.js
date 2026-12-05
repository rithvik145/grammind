/* "Bank-ready report": sends the current plan to the server and downloads one PDF with the figures,
   repayment capacity and matching schemes. Also remembers the chosen language between visits. */
async function downloadReadiness(btn){
  const inp = readInputs();
  const typed = id => { const el = document.getElementById(id); return el ? String(el.value || "").trim() : ""; };
  const body = {
    name: inp.name, businessType: inp.businessType, state: inp.state, district: inp.district,
    village: typed("inCitySearch"), pin: typed("inPincode"), udyam: inp.udyam,
    capital: inp.capital, projectCost: inp.projectCost, unitPrice: inp.unitPrice, dailyVolume: inp.volume,
    dailyCost: inp.dailyCost, loanRate: +(LOAN_RATE * 100).toFixed(2), months: LOAN_MONTHS
  };
  if (btn) btn.disabled = true;
  try {
    const r = await fetch("/api/report/readiness", { method:"POST", headers:{ "Content-Type":"application/json" }, body: JSON.stringify(body) });
    if (!r.ok) { let m = ""; try { const d = await r.json(); m = d.message || d.error || ""; } catch (_) {} throw new Error(m || "The server could not make the report"); }
    const url = URL.createObjectURL(await r.blob()), a = document.createElement("a");
    a.href = url; a.download = "grammind-readiness-report.pdf";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast("Report downloaded");
  } catch (e) {
    toast(e.message === "Failed to fetch" ? "Cannot reach the server" : e.message);
  } finally { if (btn) btn.disabled = false; }
}

(function(){
  const sel = document.getElementById("langSelect");
  if (!sel) return;
  const has = v => Array.from(sel.options).some(o => o.value === v);
  const apply = v => { if (has(v) && sel.value !== v) { sel.value = v; onLanguageChanged(); } };
  sel.addEventListener("change", () => { try { localStorage.setItem("gm_lang", sel.value); } catch (_) {} });
  try { const saved = localStorage.getItem("gm_lang"); if (saved) apply(saved); } catch (_) {}
  // the chat's language box lives outside this page; changing it there changes this page too
  window.addEventListener("storage", e => { if (e.key === "gm_lang" && e.newValue) apply(e.newValue); });
})();
