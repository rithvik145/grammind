/* Sends what a visitor does on the analysis page to the team console: entries, actions, results and errors.
   Wraps the page's own functions, so a failure in here never stops the page from working. */
(function () {
  const rawFetch = window.fetch.bind(window);
  const FIELD = /^(in[A-Z]\w*|slPriceDrop|slCostInc|shopRadius)$/;
  const typed = new Set();
  const queue = [];
  const seenErrors = new Map();
  let sending = false, lastKey = "", lastAt = 0;

  const val = id => { const el = document.getElementById(id); return el ? String(el.value).trim() : ""; };
  const label = id => {
    const l = document.querySelector('label[for="' + id + '"]');
    return (l ? l.textContent : id).replace(/\s+/g, " ").trim().slice(0, 60);
  };
  function entries() {
    const out = {};
    document.querySelectorAll("input[id], select[id]").forEach(el => {
      if (FIELD.test(el.id) && el.value !== "") out[label(el.id)] = String(el.value).slice(0, 120);
    });
    return out;
  }

  async function flush() {
    if (sending) return;
    sending = true;
    try {
      while (queue.length) {
        const r = await rawFetch("/api/activity", { method: "POST", keepalive: true,
          headers: { "Content-Type": "application/json", "X-Client-Id": API.id }, body: JSON.stringify(queue[0]) });
        if (r.status >= 500 || r.status === 429) break;      // try again later
        queue.shift();
      }
    } catch (_) { /* server not reachable: keep the queue and retry */ }
    sending = false;
  }
  setInterval(flush, 15000);

  function log(kind, title, data) {
    try {
      const key = kind + title, now = Date.now();
      if (key === lastKey && now - lastAt < 2000) return;
      if (kind === "ERROR") {                                  // a background check that keeps failing is noted once per 5 minutes
        if (now - (seenErrors.get(key) || 0) < 300000) return;
        seenErrors.set(key, now);
      }
      lastKey = key; lastAt = now;
      queue.push({ kind, title: String(title).slice(0, 200), name: val("inName"), business: String(selectedBusiness || ""),
        place: [val("inCitySearch"), val("inDistrictSearch"), val("inState")].filter(Boolean).join(", "),
        data: Object.assign({ happenedAt: new Date().toLocaleString("en-IN") }, data) });
      if (queue.length > 100) queue.shift();
      flush();
    } catch (_) {}
  }

  /** Runs {after} once the page's own function has run. */
  function watch(name, after) {
    const original = window[name];
    if (typeof original !== "function") return;
    window[name] = function (...args) {
      const result = original.apply(this, args);
      try { after(...args); } catch (_) {}
      return result;
    };
  }

  document.addEventListener("change", e => {
    const el = e.target;
    if (!el || !el.id || !FIELD.test(el.id)) return;
    typed.add(label(el.id));
    log("ACTION", "Entered " + label(el.id) + ": " + String(el.value).slice(0, 100), { field: label(el.id), value: String(el.value).slice(0, 120) });
  }, true);

  watch("go", page => log("ACTION", "Opened page: " + page, {}));
  watch("setStep", n => log("ACTION", "Moved to step " + n + " of the analysis", { entries: entries() }));
  watch("selectBusiness", (title, notify) => { if (notify !== false) log("ACTION", "Chose business: " + title, {}); });
  watch("chooseDistrict", d => log("ACTION", "Chose district: " + d, {}));
  watch("chooseCity", c => log("ACTION", "Chose village or town: " + c, {}));
  watch("showShops", () => log("ACTION", "Asked to show shops within " + (val("shopRadius") || "5") + " km", {}));
  watch("loadDemoProfile", () => log("ACTION", "Loaded a demo profile", {}));
  watch("toast", msg => log("ACTION", "Message shown: " + msg, {}));

  watch("runAnalysis", () => {
    setTimeout(() => {
      try {
        const inp = readInputs(), st = currentStress(), r = computeEngine(inp, st.pd, st.ci);
        log("ANALYSIS", "Analyzed " + inp.businessType + ": " + r.decision, {
          entries: entries(),
          changedByVisitor: Array.from(typed),
          result: { decision: r.decision, dscr: Number(r.dscr.toFixed(2)), monthlyRevenue: Math.round(r.monthlyRev),
            monthlySurplus: Math.round(r.netSurplus), emi: Math.round(r.emi), loanNeeded: Math.round(r.loanNeed),
            breakEvenUnitsPerDay: r.breakEven, readinessScore: fundabilityScore(inp) }
        });
      } catch (err) {
        log("ERROR", "The analysis failed", { error: String(err && err.message || err), entries: entries() });
      }
    }, 1500);       // after the page's own progress animation
  });

  /* every request to the server that fails, with what the visitor was told */
  window.fetch = async function (input, init) {
    const url = String((input && input.url) || input);
    const path = url.replace(location.origin, "");
    if (!path.startsWith("/api/") || path.startsWith("/api/activity")) return rawFetch(input, init);
    const method = (init && init.method) || "GET", started = Date.now();
    const seconds = () => Math.round((Date.now() - started) / 1000);
    const short = path.split("?")[0];
    try {
      const res = await rawFetch(input, init);
      if (!res.ok) {
        res.clone().text().then(t => log("ERROR", "Request failed (" + res.status + "): " + method + " " + short,
          { request: path.slice(0, 300), status: res.status, serverSaid: t.slice(0, 500), seconds: seconds() })).catch(() => {});
      } else if (short === "/api/shops") {
        res.clone().json().then(d => d.found
          ? log("ACTION", "Shop search found " + d.total + " shops", { seconds: seconds() })
          : log("ERROR", "Shop search showed: " + d.reason, { request: path.slice(0, 300), seconds: seconds() })).catch(() => {});
      }
      return res;
    } catch (err) {
      if (!err || err.name !== "AbortError")
        log("ERROR", "Could not reach the server: " + method + " " + short, { request: path.slice(0, 300), error: String(err && err.message || err), seconds: seconds() });
      throw err;
    }
  };

  /* faults in the page itself */
  window.addEventListener("error", e => {
    if (e.message) log("ERROR", "Page error: " + e.message, { where: String(e.filename || "").replace(location.origin, "") + ":" + e.lineno });
  });
  window.addEventListener("unhandledrejection", e => log("ERROR", "Page error: " + String(e.reason && e.reason.message || e.reason), {}));
})();
