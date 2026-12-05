/* ===== Business Radar: nearby density, SWAYAM courses, schemes, licences, seasons ===== */
(function(){
  const CAT = {
    "Agri & Allied":        { per10k:14, lic:["agri"], season:[6,6,7,8,9,7,6,6,8,9,8,6], term:"agriculture" },
    "Food Processing":      { per10k:9,  lic:["food"], season:[6,6,7,7,8,7,6,6,8,10,9,9], term:"food processing" },
    "Manufacturing & Craft":{ per10k:11, lic:["mfg"],  season:[6,6,6,6,5,5,5,6,8,10,10,8], term:"entrepreneurship" },
    "Clean Tech & Infra":   { per10k:3,  lic:["mfg"],  season:[5,7,9,9,8,5,5,6,7,8,7,6], term:"renewable energy" },
    "Services & Retail":    { per10k:18, lic:["svc"],  season:[7,6,7,7,8,6,6,7,8,10,10,9], term:"entrepreneurship" }
  };
  const MONTHS = ["J","F","M","A","M","J","J","A","S","O","N","D"];
  const LICS = {
    base:[["Udyam registration (free, online)","udyamregistration.gov.in"],["Bank current account in the business name",""],["Trade licence from your Gram Panchayat / municipality",""],["GST registration if sales cross the limit for your state and type",""]],
    food:[["FSSAI licence or registration","foscos.fssai.gov.in"],["Pollution control board consent, if processing at scale",""]],
    agri:[["Animal husbandry / fisheries / agriculture department registration for your activity",""],["Veterinary or soil/water health certificate where required",""]],
    mfg:[["Factory or shop-and-establishment registration",""],["Pollution control board consent, if your unit emits or discharges",""],["BIS or product standard mark, if your product needs one",""]],
    svc:[["Shop and establishment registration",""],["Professional or service-specific licence, if any",""]]
  };
  const SCHEMES = (cat, cost) => {
    const out = [];
    const mudra = cost<=50000?"Shishu (up to ₹50,000)":cost<=500000?"Kishor (₹50,001 to ₹5 lakh)":cost<=1000000?"Tarun (₹5 to ₹10 lakh)":cost<=2000000?"Tarun Plus (₹10 to ₹20 lakh)":null;
    out.push({n:"PM MUDRA Yojana", fit:!!mudra, d: mudra?`Collateral-free loan. Your project cost fits the ${mudra} band. Ask any bank, NBFC or MFI.`:"Your project cost is above the ₹20 lakh Mudra ceiling.", u:"https://www.mudra.org.in"});
    if(cat!=="Agri & Allied") out.push({n:"PMEGP", fit:cost<=5000000, d:"Subsidy of roughly 15% to 35% of project cost on new manufacturing or service units. Higher for rural areas and special categories. Apply on the PMEGP portal before you buy equipment.", u:"https://www.kviconline.gov.in/pmegpeportal"});
    else out.push({n:"PMEGP", fit:false, d:"Many animal-rearing activities are on the PMEGP negative list. Check the list on the portal before applying.", u:"https://www.kviconline.gov.in/pmegpeportal"});
    if(cat==="Food Processing") out.push({n:"PM Formalisation of Micro Food Processing (PMFME)", fit:cost<=3000000, d:"Credit-linked subsidy of 35% of project cost, capped at ₹10 lakh, for existing micro food units.", u:"https://pmfme.mofpi.gov.in"});
    if(cat==="Agri & Allied"||cat==="Food Processing") out.push({n:"Agriculture Infrastructure Fund", fit:true, d:"3% interest subvention on loans up to ₹2 crore for post-harvest and farm infrastructure.", u:"https://agriinfra.dac.gov.in"});
    out.push({n:"Udyam registration", fit:true, d:"Free. Unlocks priority-sector loans and most MSME schemes. Do this first.", u:"https://udyamregistration.gov.in"});
    return out;
  };
  const h = s => (window.esc?window.esc(s):String(s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])));
  const fmt = n => Number(n).toLocaleString("en-IN");
  const g = id => document.getElementById(id);
  let tab = "near";

  function hashOf(s){ return s.split("").reduce((a,c,i)=>a+c.charCodeAt(0)*(i+3),0); }
  function ctx(){
    const sec = BIZ_SECTORS.find(b=>b.title===selectedBusiness)||BIZ_SECTORS[0];
    const cat = CAT[sec.category]||CAT["Services & Retail"];
    const pop = Math.max(0, Number(g("inPopulation")&&g("inPopulation").value)||0);
    const cost = Math.max(0, Number(g("inProjectCost")&&g("inProjectCost").value)||0);
    const st = (g("inState")&&g("inState").value)||"";
    const di = (g("inDistrictSearch")&&g("inDistrictSearch").value)||"";
    return {sec,cat,pop,cost,st,di};
  }
  function rng(seed){ let x=seed%2147483647||7; return ()=>(x=x*16807%2147483647)/2147483647; }
  function linkChip(){
    const v=((g("inUdyam")&&g("inUdyam").value)||"").trim().toUpperCase();
    const ok=/^UDYAM-[A-Z]{2}-\d{2}-\d{7}$/.test(v);
    const rec=ok&&typeof UDYAM_RECORDS!=="undefined"&&UDYAM_RECORDS[v];
    return ok?`<div class="rd-link on"><i></i>Connected through Udyam · ${h(v)}${rec?" · verified record":""}</div>`
      :`<div class="rd-link off"><i></i>Not connected to Udyam yet. Enter your Udyam number in Step 1 to link your business.</div>`;
  }
  function mapSvg(c,count){
    const W=640,H=420,cx=W/2,cy=H/2,R=[70,140,200];
    const udy=((g("inUdyam")&&g("inUdyam").value)||"").trim().toUpperCase();
    const info=getNearbyUdyamCompetitors(c.st||"Telangana",c.di||"Hyderabad",c.sec.title,udy);
    const r=rng(hashOf(`${c.st}|${c.di}|${c.sec.title}`)+11);
    const n=Math.min(36,Math.max(4,Math.round(Math.sqrt(count))));
    let dots="";
    for(let i=0;i<n;i++){const a=r()*6.283,d=22+Math.sqrt(r())*(R[2]-26);dots+=`<circle class="dot" cx="${(cx+Math.cos(a)*d*1.45).toFixed(1)}" cy="${(cy+Math.sin(a)*d).toFixed(1)}" r="4"/>`;}
    let peers="";
    info.peers.forEach((p,i)=>{
      const km=parseFloat(p.km),d=Math.min(R[2]-10,70+km/12*(R[2]-80)),a=-0.9+i*(6.283/Math.max(info.peers.length,1))+r()*0.4;
      const x=cx+Math.cos(a)*d*1.45,y=cy+Math.sin(a)*d,left=x>W-170;
      const lab=p.udyam.slice(-12);
      peers+=`<g><circle class="peer" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="8"/><rect class="tagbg" x="${(left?x-136:x+12).toFixed(1)}" y="${(y-11).toFixed(1)}" width="124" height="22" rx="11"/><text class="tag" x="${(left?x-74:x+74).toFixed(1)}" y="${(y+4).toFixed(1)}" text-anchor="middle">${h(lab)} · ${p.km} km</text></g>`;
    });
    return `<svg class="rd-map" viewBox="0 0 ${W} ${H}" role="img" aria-label="Map of businesses around you within 30 kilometres">
      ${R.map((x,i)=>`<ellipse class="ring" cx="${cx}" cy="${cy}" rx="${x*1.45}" ry="${x}"/><text class="rl" x="${cx+x*1.45*0.72+4}" y="${cy-x*0.7-4}">${[5,15,30][i]} km</text>`).join("")}
      ${dots}${peers}
      <circle class="me" cx="${cx}" cy="${cy}" r="11"/><text class="tag" x="${cx}" y="${cy+28}" text-anchor="middle">You are here</text></svg>
      <div class="rd-legend"><span class="l1">You</span><span class="l2">Udyam-registered peers</span><span class="l3">Other similar businesses (spread is illustrative)</span></div>`;
  }
  function near(c){
    const j = 0.8 + (hashOf(`${c.st}|${c.di}|${c.sec.title}`)%41)/100;   // 0.80 to 1.20 local variation
    const dens = c.cat.per10k*j;
    const count = Math.round(c.pop/10000*dens);
    const ratio = dens/c.cat.per10k;
    const pos = Math.min(96,Math.max(4,(ratio-0.7)/0.6*100));
    const verdict = ratio<0.9?"Room to grow: fewer businesses than usual for this size of area.":ratio<1.1?"Typical: about as many as you would expect.":"Crowded: more than usual. You need a clear edge such as quality, price or delivery.";
    const per = count? Math.round(c.pop/count):0;
    return linkChip()+mapSvg(c,count)+`<div class="rd-big">
      <div class="rd-num"><b>~${fmt(count)}</b><span>similar businesses in your area (population ${fmt(c.pop)})</span></div>
      <div class="rd-num"><b>${dens.toFixed(1)}</b><span>per 10,000 people. Usual level: ${c.cat.per10k}</span></div>
      <div class="rd-num"><b>${fmt(per)}</b><span>people for each business</span></div></div>
      <div class="rd-meter" aria-hidden="true"><i style="left:${pos}%"></i></div>
      <div class="rd-scale"><span>Few competitors</span><span>Usual</span><span>Crowded</span></div>
      <p style="margin:12px 0 4px"><b>${h(verdict)}</b></p>
      <p class="note">The map shows your area at three distances. Peer names and positions come from sample Udyam data until a real district file is loaded, and the grey dots only show how crowded the estimate is. The count is a model estimate from your area's population and typical business density for the sector. It is not a registry count. SWAYAM does not publish business counts. For exact numbers, use your District Industries Centre (DIC) or the Udyam registry's district reports.</p>`;
  }
  function learn(c){
    const q = c.sec.title.split("&")[0].trim();
    const link = t => "https://swayam.gov.in/explorer?searchText="+encodeURIComponent(t);
    return `<p>SWAYAM is the government's free online course platform. It teaches skills but does not hold business data. Search it for courses that match <b>${h(c.sec.title)}</b>:</p>
      <ul class="rd-list">
        <li class="rd-item"><h4>Courses on ${h(q)}</h4><p>Free to learn. Certificates are optional and paid.</p><a href="${link(q)}" target="_blank" rel="noopener">Search SWAYAM for “${h(q)}”</a></li>
        <li class="rd-item"><h4>Courses on ${h(c.cat.term)}</h4><p>Wider skills for this type of business.</p><a href="${link(c.cat.term)}" target="_blank" rel="noopener">Search SWAYAM for “${h(c.cat.term)}”</a></li>
        <li class="rd-item"><h4>Business basics</h4><p>Costing, bookkeeping and marketing for first-time owners.</p><a href="${link("small business management")}" target="_blank" rel="noopener">Search SWAYAM for “small business management”</a></li>
      </ul>`;
  }
  function schemes(c){
    return `<p class="note">Your project cost: <b>₹${fmt(c.cost)}</b>. Limits change, so confirm each on the official page before you apply.</p><ul class="rd-list">`+
      SCHEMES(c.sec.category,c.cost).map(s=>`<li class="rd-item"><h4>${h(s.n)}<span class="rd-fit ${s.fit?"y":"n"}">${s.fit?"Likely fits":"Check eligibility"}</span></h4><p>${h(s.d)}</p><a href="${s.u}" target="_blank" rel="noopener">Official page</a></li>`).join("")+"</ul>";
  }
  function licence(c){
    const key = "gm_lic_"+c.sec.title;
    let done = {}; try{ done = JSON.parse(localStorage.getItem(key)||"{}"); }catch(e){}
    const items = [].concat(LICS.base, ...c.cat.lic.map(k=>LICS[k]));
    const n = items.filter((_,i)=>done[i]).length;
    return `<div><b>${n} of ${items.length} done</b></div><div class="rd-prog"><i style="width:${n/items.length*100}%"></i></div>
      <div class="rd-chk">`+items.map((it,i)=>`<label><input type="checkbox" data-lic="${i}" ${done[i]?"checked":""}><span>${h(it[0])}${it[1]?` <span class="note">(${h(it[1])})</span>`:""}</span></label>`).join("")+`</div>`;
  }
  function season(c){
    const s = c.cat.season, mx = Math.max(...s), mn = Math.min(...s);
    const best = MONTHS.map((m,i)=>i).filter(i=>s[i]===mx).map(i=>["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i]);
    const low = MONTHS.map((m,i)=>i).filter(i=>s[i]===mn).map(i=>["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"][i]);
    return `<div class="rd-cal" role="img" aria-label="Demand by month">`+s.map(v=>`<div class="${v===mx?"hi":v===mn?"lo":""}" style="height:${v/mx*100}%"></div>`).join("")+`</div>
      <div class="rd-months">${MONTHS.map(m=>`<span>${m}</span>`).join("")}</div>
      <p style="margin-top:10px"><b>Busiest:</b> ${best.join(", ")}. <b>Slowest:</b> ${low.join(", ")}.</p>
      <p class="note">Rough pattern for this kind of business across India, built from harvest and festival cycles. Your local market may differ. Keep cash aside for the slow months.</p>`;
  }
  window.GM_SCHEMES = SCHEMES;
  window.renderSchemeResults = function(){
    const rb = g("resultBox"); if(!rb) return;
    let box = g("schemeResults");
    if(!box){ box = document.createElement("div"); box.id = "schemeResults"; box.className = "card pad"; box.style.marginTop = "16px"; rb.appendChild(box); }
    const c = ctx();
    const list = SCHEMES(c.sec.category, c.cost);
    const yes = list.filter(x=>x.fit && x.n!=="Udyam registration");
    box.innerHTML = `<div class="sec-title">Schemes that apply to your business</div>
      <p class="note">${h(c.sec.icon||"")} <b>${h(c.sec.title)}</b>${c.di?" in "+h(c.di):""} with a project cost of <b>₹${fmt(c.cost)}</b>. ${yes.length?`<b>${yes.length}</b> scheme${yes.length>1?"s":""} look like a match.`:"No scheme is a clear match yet. Try changing the project cost."}</p>
      <ul class="rd-list">`+list.map(x=>`<li class="rd-item"><h4>${h(x.n)}<span class="rd-fit ${x.fit?"y":"n"}">${x.fit?"Likely fits":"Check eligibility"}</span></h4><p>${h(x.d)}</p><a href="${x.u}" target="_blank" rel="noopener">Official page</a></li>`).join("")+`</ul>
      <p class="note" style="margin-top:10px">Limits and rules change. Confirm each scheme on its official page, and apply to your bank or District Industries Centre.</p>`;
  };
  const R = {near,learn,schemes,licence,season};
  function render(){
    const el = g("bizRadar"); if(!el) return;
    const c = ctx();
    g("rdTitle").textContent = `${c.sec.icon||""} ${c.sec.title}`;
    g("rdSub").textContent = `${c.di||"Your district"}${c.st?", "+c.st:""}`;
    Object.keys(R).forEach(k=>{ g("rd-"+k).hidden = k!==tab; });
    g("rd-"+tab).innerHTML = R[tab](c);
    el.querySelectorAll(".rd-tab").forEach(b=>b.setAttribute("aria-selected", b.dataset.rd===tab));
  }
  window.renderBizRadar = render;
  document.addEventListener("click",e=>{
    const b = e.target.closest && e.target.closest(".rd-tab"); if(!b) return;
    tab = b.dataset.rd; render();
  });
  document.addEventListener("change",e=>{
    if(!e.target.matches || !e.target.matches("[data-lic]")) return;
    const c = ctx(), key = "gm_lic_"+c.sec.title; let d = {};
    try{ d = JSON.parse(localStorage.getItem(key)||"{}"); d[e.target.dataset.lic] = e.target.checked; localStorage.setItem(key, JSON.stringify(d)); }catch(_){}
    render();
  });
  ["inPopulation","inProjectCost","inUdyam"].forEach(id=>{ const x=g(id); if(x) x.addEventListener("input",()=>{ clearTimeout(window._rdT); window._rdT=setTimeout(render,250); }); });
  render();
})();
