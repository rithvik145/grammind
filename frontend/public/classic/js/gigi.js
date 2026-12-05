/* ===== Gigi chat: instant answers, then a person takes over after 10 messages ===== */
(function(){
  var LIMIT = 10, KEY = "gm_chat_v2"; try{ localStorage.removeItem("gm_chat"); }catch(_){}
  var $c = function(id){ return document.getElementById(id); };
  var S = { log:[], n:0, mode:"ai", seen:{}, queue:[] };
  try{ var saved = JSON.parse(localStorage.getItem(KEY)||"null"); if(saved) S = Object.assign(S, saved); }catch(_){}
  function save(){ try{ S.log = S.log.slice(-80); localStorage.setItem(KEY, JSON.stringify(S)); }catch(_){} }
  function E(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];}); }
  function md(s){ return E(s).replace(/\*\*(.+?)\*\*/g,"<b>$1</b>").replace(/\n/g,"<br>"); }
  function rs(n){ return "₹" + Math.round(Number(n)||0).toLocaleString("en-IN"); }

  /* ---------- numbers in text: 2 lakh, 50k, 1.5 crore, 60,000 ---------- */
  function nums(t){
    var out = [], re = /(\d[\d,]*(?:\.\d+)?)\s*(lakhs?|lacs?|l\b|crores?|cr\b|k\b|thousand|%|percent|years?|yrs?|months?|mo\b)?/gi, m;
    while((m = re.exec(t))){
      var v = parseFloat(m[1].replace(/,/g,"")), u = (m[2]||"").toLowerCase();
      if(/^l|lac|lakh/.test(u)) v *= 1e5; else if(/^cr/.test(u)) v *= 1e7; else if(u==="k"||u==="thousand") v *= 1e3;
      out.push({ v:v, u: /%|percent/.test(u) ? "%" : /^y/.test(u) ? "y" : /^mo/.test(u) ? "m" : "" });
    }
    return out;
  }
  function emiOf(p, rate, months){ var r = rate/1200; return r ? p*r*Math.pow(1+r,months)/(Math.pow(1+r,months)-1) : p/months; }

  /* ---------- context from the app ---------- */
  function sector(){ try{ return BIZ_SECTORS.find(function(b){return b.title===selectedBusiness;}) || BIZ_SECTORS[0]; }catch(_){ return null; } }
  function place(){ var d=$c("inDistrictSearch"), s=$c("inState"); return [(d&&d.value)||"", (s&&s.value)||""].filter(Boolean).join(", "); }
  function myName(){ var n=$c("inName"); return (n&&n.value.trim()) || ""; }

  /* ---------- what Gigi knows ---------- */
  var HELP = "I can help with:\n• Checking if a loan is safe to repay\n• EMI sums, like **EMI for 2 lakh at 12% for 3 years**\n• Government schemes with sources (try **schemes for dairy in Tamil Nadu** or **tell me about PMEGP**)\n• Census 2011 population of a district, listings, and best districts for opportunity\n• Schemes that fit your business\n• DSCR, break-even, surplus and other words\n• Udyam, licences, courses and finding your way around\nFor anything else, I pass your question to a person.";
  var VOCAB = ["schemes","scheme","loan","loans","emi","repay","repayment","business","interest","dscr","break","even","surplus","udyam","licence","license","course","courses","swayam","population","census","nearby","competitors","passport","funding","invest","profile","analyze","advisory","language","dark","theme","person","human","help","calculate","calculator","months","years","lakh","crore","mudra","pmegp","pmfme","subsidy","government","yojana","cibil","credit","collateral","rate","risk","safe","income","sales","spend","cost","money","village","district","hello","thanks","bye","explain","more","details","what","how","much","can","get","apply","register","gst","fssai","monthly","payment","bank","limit","score","tips","default","stress","test","print","download","radar","map","bigger","night","light","open","show","take","start","tell","without"];
  var HINGLISH = {kitna:"how much",kitni:"how much",kya:"what",paisa:"money",paise:"money",milega:"get",milegi:"get",chahiye:"need",sarkari:"government",saal:"years",sal:"years",mahina:"months",mahine:"months",bahut:"very",kaise:"how",kahan:"where",samjhao:"explain",samjha:"explain",byaj:"interest",vaddi:"interest",kisht:"emi",bina:"without",lene:"take",karz:"loan",udhaar:"loan",chukana:"repay",dukaan:"business",batao:"tell",bataiye:"tell"};
  function lev(a,b){ var m=a.length,n=b.length,d=[],i,j; for(i=0;i<=m;i++) d[i]=[i]; for(j=0;j<=n;j++) d[0][j]=j;
    for(i=1;i<=m;i++) for(j=1;j<=n;j++) d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1)); return d[m][n]; }
  function clean(raw){
    var t = String(raw||"").toLowerCase().replace(/₹/g," ").replace(/[^a-z0-9%.,\s]/g," ").replace(/\s+/g," ").trim();
    t = t.replace(/\b(pls|plz|plzz|please|ji|sir|madam|bhai|didi|kindly)\b/g," ").replace(/\s+/g," ").trim();
    return t.split(" ").map(function(w){
      if(HINGLISH[w]) return HINGLISH[w];
      if(/\d/.test(w) || w.length<4 || VOCAB.indexOf(w)>=0) return w;
      var best=w, bd=99; VOCAB.forEach(function(v){ var d=lev(w,v); if(d<bd){ bd=d; best=v; } });
      return bd <= (w.length>=7?2:1) ? best : w;
    }).join(" ");
  }
  var DETAIL = {
    emi:"**How EMI works:** the bank splits every payment into interest (the cost of borrowing) and principal (the loan itself). Early on most of it is interest. A lower rate or a longer term makes each EMI smaller, but you pay more in total.",
    dscr:"**Why banks use DSCR:** it asks whether the business pays for itself before it pays the bank. A ratio of 1.25 gives a buffer, so one bad month doesn't cause a missed EMI. Improve it by cutting costs, raising sales, or borrowing less.",
    surplus:"**Why surplus matters:** it is your real cushion. Keep at least one EMI's worth set aside for slow months or a price drop. The stress test in Step 3 checks this for you.",
    breakeven:"**Break-even in practice:** sell fewer units than break-even in a day and you lose money that day. Set a daily target of break-even plus a margin.",
    schemes:"**Using schemes well:** apply before buying equipment, because most subsidies are paid only after approval. Keep your Udyam certificate, bank statement and project quote ready."
  };
  function loanAnswer(p, rate, months, lead){
    var e = emiOf(p, rate, months);
    return { t:(lead?lead+"\n":"")+"For a loan of **"+rs(p)+"** at **"+rate+"%** a year for **"+months+" months**:\nEMI ≈ **"+rs(e)+"** a month\nTotal paid ≈ "+rs(e*months)+" (interest "+rs(e*months-p)+")", a:[["Explain EMI","explain more"]] };
  }
  var NEW_RULES = [
    { id:"followup", k:/^(explain|explain more|more|more details|details|tell me more|elaborate|why|how come|samjhao|batao more)$/,
      f:function(){ var d = DETAIL[S.topic]; return d ? { t:d } : { t:"Ask me about a topic first, then say **explain more**. For example: what is DSCR?" }; } },
    { id:"ctxnums", k:/^((what about|how about|and|also|for|at|with|if|make it|change to|then|at|it|interest|rate|years?|yrs?|months?|saal|lakhs?|crore|k|\d+(\.\d+)?%?|[\d.,]+|%)\s*)+$/,
      f:function(t){
        if(!S.ctx) return null;
        var ns = nums(t), p = ns.filter(function(x){return !x.u && x.v>=1000;})[0], r = ns.filter(function(x){return x.u==="%";})[0],
            y = ns.filter(function(x){return x.u==="y";})[0], m = ns.filter(function(x){return x.u==="m";})[0];
        if(!p && !r && !y && !m) return null;
        var c = S.ctx, principal = p ? p.v : c.p, rate = r ? r.v : c.r, months = m ? m.v : (y ? y.v*12 : c.n);
        return loanAnswer(principal, rate, months, "Same loan, changed "+(p?"amount":r?"interest":"time")+":");
      } },
    { id:"interest", k:/interest rate|rate of interest|byaj|what rate|bank rate|interest kitna|what is interest/,
      f:function(){ return { t:"Interest rates depend on the bank, the scheme and your repayment record. MUDRA loans are usually a few points below ordinary business loans. Ask your bank for the exact rate, then use it in the EMI check.", a:[["Calculate an EMI","emi"]] }; } },
    { id:"maxloan", k:/how much (loan|money|can i (get|borrow))|loan (amount|limit)|max(imum)? loan|kitna loan|loan milega|loan limit/,
      f:function(){ return { t:"**PM MUDRA** loans come in bands: **Shishu** up to ₹50,000, **Kishor** up to ₹5 lakh, **Tarun** up to ₹10 lakh and **Tarun Plus** up to ₹20 lakh. How much you get depends on your repayment ability, so a DSCR of 1.25 or more helps most.", a:[["Check my repayment","go:advisory"]] }; } },
    { id:"collateral", k:/collateral|security|guarantee|without (property|guarantee|security)|no property/,
      f:function(){ return { t:"Many small loans need **no collateral**. PM MUDRA loans are collateral-free, so you don't pledge land or property. Banks still check you can repay, so your numbers matter." }; } },
    { id:"credit", k:/cibil|credit score|credit history|credit bureau|credit report/,
      f:function(){ return { t:"A **credit score** (CIBIL) is a 300 to 900 number built from past loan and card repayments. Above 700 usually helps. If you have none yet, a small loan repaid on time is the easiest way to build one." }; } },
    { id:"repaytips", k:/missed|late payment|default|pay back|can'?t pay|cannot pay|how to repay|stop paying|repayment (problem|tips|help)|^tips$/,
      f:function(){ return { t:"**Tips to repay on time:**\n• Keep one EMI's worth of money set aside\n• Pay the EMI on a fixed date, right after sales come in\n• Tell the bank early if a month is bad. They often restructure\n• Re-run the stress test when costs change" }; } },
    { id:"ack", k:/^(ok|okay|hmm+|acha|achha|theek hai|got it|understood|good|nice)$/,
      f:function(){ return { t:"Great. Ask me anything else, or tap **Ask a person** if you want a human." }; } }
  ];
  function think(raw){
    var t = clean(raw);
    if(!t) return null;
    var all = NEW_RULES.concat(A), r = null;
    for(var i=0;i<all.length && !r;i++){
      if(!all[i].k.test(t)) continue;
      r = all[i].f(t);
    }
    if(!r) return null;
    var TOP = [[/\bemi\b|installment|monthly payment/,"emi"],[/dscr|debt service|coverage ratio/,"dscr"],[/surplus|profit|left over|savings/,"surplus"],[/break.?even/,"breakeven"],[/scheme|yojana|subsidy|mudra|pmegp|pmfme/,"schemes"]];
    for(var q=0;q<TOP.length;q++) if(TOP[q][0].test(t)){ S.topic = TOP[q][1]; break; }
    return r;
  }

  var A = [
    { k:/\b(talk|speak|chat|connect)\b.*\b(person|human|team|agent|someone|staff|officer)\b|customer care|helpline|call me|real person/,
      f:function(){ return { human:true }; } },
    { k:/^(hi+|hello|hey|namaste|namaskar|vanakkam|namaskaram|sat sri akal|salaam|good (morning|evening|afternoon))\b/,
      f:function(){ var n=myName(); return { t:"Namaste" + (n?" "+n:"") + "! I am Gigi. Ask me anything about your business, loans or schemes.", a:[["Can my business repay?","ask:can my business repay"],["Which schemes fit me?","ask:schemes"]] }; } },
    { k:/thank|dhanyavad|shukriya|nandri|great|awesome|super\b/,
      f:function(){ return { t:"Happy to help! Anything else?" }; } },
    { k:/^(bye|goodbye|see you|ok bye|tata)\b/,
      f:function(){ return { t:"Bye! I'm here whenever you need me. Tap my face at the bottom of the screen." }; } },
    { k:/who are you|what can you do|help me|\bhelp\b|what do you do|your name/,
      f:function(){ return { t:HELP }; } },
    { k:/\bemi\b|installment|instalment|monthly payment/,
      f:function(t){
        var ns = nums(t), p = ns.filter(function(x){return !x.u && x.v>=1000;})[0], r = ns.filter(function(x){return x.u==="%";})[0],
            y = ns.filter(function(x){return x.u==="y";})[0], m = ns.filter(function(x){return x.u==="m";})[0];
        if(!p) return { t:"**EMI** is the fixed amount you pay the bank every month until the loan is cleared. It includes interest.\n\nTell me the loan, interest and time and I'll work it out, like: **EMI for 2 lakh at 12% for 3 years**." };
        var rate = r ? r.v : 12, months = m ? m.v : (y ? y.v*12 : 36), e = emiOf(p.v, rate, months);
        S.ctx = { p:p.v, r:rate, n:months }; save();
        return { t:"For a loan of **"+rs(p.v)+"** at **"+rate+"%** a year for **"+months+" months**:\nEMI ≈ **"+rs(e)+"** a month\nTotal paid ≈ "+rs(e*months)+" (interest "+rs(e*months-p.v)+")"+(r&&(y||m)?"":"\n\nI assumed "+(r?"":"12% interest")+(r||(y||m)?"":" and ")+((y||m)?"":"3 years")+". Tell me yours to change it.") };
      } },
    { k:/\b(sell|sales|earn|income|revenue)\b.*\b(spend|cost|expense)/,
      f:function(t){
        var ns = nums(t).filter(function(x){return x.v>0;}).map(function(x){return x.v;});
        if(ns.length<2) return { t:"Tell me three monthly numbers, like: **I sell 60000, spend 38000, EMI 9000**." };
        var left = ns[0]-ns[1], emi = ns[2]||0, ratio = emi ? left/emi : null;
        var v = left<=0 ? "**High risk.** Costs are more than sales, so nothing is left for a loan."
          : ratio===null ? "You keep **"+rs(left)+"** a month. Add your EMI and I'll check the loan."
          : ratio>=1.25 ? "**Looks safe.** What is left covers the EMI "+ratio.toFixed(1)+" times."
          : ratio>=1 ? "**Tight.** It only just covers the EMI. Cut costs or borrow less."
          : "**High risk.** It covers only "+Math.round(ratio*100)+"% of the EMI.";
        return { t:"Left each month: **"+rs(left)+"**\n"+v, a:[["Run the full check","go:advisory"]] };
      } },
    { k:/my (result|business|score|analysis|plan)|am i safe|can (i|my business) (repay|pay|get)|safe to (fund|borrow)|will (i|my business) (get|grow)|loan chahiye|repay/,
      f:function(){
        try{
          var inp = readInputs(), e = computeEngine(inp,0,0), s = sector();
          var lbl = {go:"GO: safe to fund", modify:"MODIFY: needs changes", risk:"HIGH RISK"}[e.decisionKey] || e.decisionKey;
          return { t:"For **"+(s?s.title:"your business")+"**"+(place()?" in "+place():"")+" with the numbers you entered:\n• Left each month: **"+rs(e.netSurplus)+"**\n• EMI: **"+rs(e.emi)+"**\n• DSCR: **"+e.dscr.toFixed(2)+"x**\n• Verdict: **"+lbl+"**\n\nChange the numbers on the Business Advisory page to try other plans.", a:[["Open my analysis","go:advisory"],["Which schemes fit me?","ask:schemes"]] };
        }catch(_){ return { t:"Fill in your business on the Business Advisory page first, then ask me again.", a:[["Start now","go:startbiz"]] }; }
      } },
    { k:/dscr|debt service|coverage ratio/,
      f:function(){ return { t:"**DSCR** (Debt Service Coverage Ratio) = money left each month ÷ EMI.\n• **1.25 or more**: safe, banks like this\n• **1.0 to 1.25**: tight\n• **below 1.0**: you can't cover the EMI\nExample: ₹22,000 left and a ₹9,000 EMI gives 2.4x." }; } },
    { k:/break.?even/,
      f:function(){ return { t:"**Break-even** is how many units you must sell each day just to cover your daily costs. Sell more than that and you make a profit." }; } },
    { k:/surplus|profit|left over|savings/,
      f:function(){ return { t:"**Monthly surplus** is what is left after all running costs. That money pays your EMI, so it must be bigger than the EMI." }; } },
    { k:/fundab|score/,
      f:function(){ return { t:"The **fundability score** (0 to 100) combines how much is left after costs, how well it covers the EMI, how it holds up in a bad month, and how far you are above break-even. 72+ with a strong DSCR counts as low risk." }; } },
    { k:/stress|bad month|price (drop|fall)|worst case/,
      f:function(){ return { t:"The **stress test** asks: what if prices drop and costs rise? It checks your loan still gets paid at -20% price and +20% cost. You'll find it in Step 3 of Business Advisory.", a:[["Open Business Advisory","go:advisory"]] }; } },
    { k:/scheme|yojana|subsidy|mudra|pmegp|pmfme|government (help|loan|support)|sarkari|grant/,
      f:function(){
        var s = sector(), c = $c("inProjectCost"), cost = Number(c&&c.value)||0;
        if(!window.GM_SCHEMES || !s) return { t:"Popular ones: **PM MUDRA** (collateral-free loans up to ₹20 lakh), **PMEGP** (subsidy on new units), **PMFME** (food processing). Pick your business in Business Advisory and I'll match them." };
        var list = window.GM_SCHEMES(s.category, cost).filter(function(x){return x.fit;});
        return { t:"For **"+s.title+"** with a project cost of **"+rs(cost)+"**, these look like a match:\n"+list.map(function(x){return "• **"+x.n+"**: "+x.d;}).join("\n")+"\n\nRules change, so confirm on each official page before applying.", a:[["See all schemes","go:advisory"]] };
      } },
    { k:/udyam|msme registration|register (my )?business/,
      f:function(){ return { t:"**Udyam registration** is free and online at udyamregistration.gov.in. You need Aadhaar and PAN. It unlocks priority bank loans and most MSME schemes. Already have one? Enter it in Step 1 of Business Advisory." }; } },
    { k:/licen[cs]e|fssai|gst|permit|trade licen/,
      f:function(){ return { t:"Most small businesses need: **Udyam**, a **trade licence** from the panchayat or municipality, and **GST** if sales cross the limit. Food businesses also need **FSSAI**. Open the Licence checklist tab in Step 2 for your exact list.", a:[["Open checklist","go:advisory"]] }; } },
    { k:/swayam|course|learn|training|skill/,
      f:function(){ var s=sector(); return { t:"**SWAYAM** (swayam.gov.in) has free government courses. Search for "+(s?"**"+s.title.split("&")[0].trim()+"**":"your business")+" or **small business management**. The Learn it tab in Step 2 has direct links." }; } },
    { k:/population|census|how many people/,
      f:function(){ var p=$c("inPopulation"); return { t:"Population comes from the **Census of India 2011** for your district or sub-district."+(p&&p.value?" Right now it is **"+Number(p.value).toLocaleString("en-IN")+"** for "+(place()||"your area")+".":"")+" Pick your village or town in Step 1 to update it." }; } },
    { k:/nearby|competit|how many business|crowd|radar|map/,
      f:function(){ return { t:"Pick a business in Step 2 of Business Advisory. The **Business radar** shows roughly how many similar businesses are around you, on a 5/15/30 km map. Those counts are estimates, not a registry count.", a:[["Open Step 2","go:advisory"]] }; } },
    { k:/which business|what business|business idea|best business|start what|suggest.*business/,
      f:function(){ return { t:"It depends on your village. Good low-cost starters are **mushroom growing**, **dairy**, **poultry** and **flour/dal mills**. Open Step 2, pick a few, and compare which one shows GO for your numbers.", a:[["Compare businesses","go:advisory"]] }; } },
    { k:/invest|fund (a|someone|business)|lend|support a business|back a business/,
      f:function(){ return { t:"On the **Invest** page you'll see village businesses asking for funds, with their risk and repayment score. Tap **Consider Funding** to offer an amount. No money moves through GRAMMIND.", a:[["Open Invest","go:invest"]] }; } },
    { k:/passport|pdf|print|download (my )?report/,
      f:function(){ return { t:"Your **Business Passport** is a one-page summary for banks and supporters. Open it and tap **Print / Save PDF**.", a:[["Open Passport","go:passport"]] }; } },
    { k:/my funding|offers|who funded|interest(s)? (in|on) my/,
      f:function(){ return { t:"**My Funding** shows offers from supporters on your listed business.", a:[["Open My Funding","go:funding"]] }; } },
    { k:/language|hindi|tamil|telugu|bengali|marathi|gujarati|kannada|malayalam|punjabi|urdu/,
      f:function(){ return { t:"Use the language menu at the top of the page. GRAMMIND works in 11 Indian languages." }; } },
    { k:/dark|night mode|light mode|theme/,
      f:function(){ return { t:"Tap the moon button at the top to switch between light and dark.", a:[["Switch now","do:theme"]] }; } },
    { k:/(big|large|bigger|small)(ger)? (text|font|letters)|can'?t read|zoom/,
      f:function(){ return { t:"Tap **A+** at the top to make the text bigger.", a:[["Make text bigger","do:text"]] }; } },
    { k:/data|privacy|saved|safe is my|delete my/,
      f:function(){ return { t:"Your details are saved in GRAMMIND's database so you can come back later. Only the GRAMMIND team can see them. To remove them, ask a person here." }; } },
    { k:/\b(open|go to|take me|show( me)?)\b.*\b(home|invest|passport|funding|advisory|analy[sz]e)/,
      f:function(t){ var p = /invest/.test(t)?"invest":/passport/.test(t)?"passport":/funding/.test(t)?"funding":/home/.test(t)?"home":"advisory"; return { t:"Opening it now.", a:[], go:p }; } },
    { k:/analy[sz]e|start|how (do|to) (i )?use|get started|begin|check my business/,
      f:function(){ return { t:"Three steps: tell us about your business, see if it can repay a loan, and find schemes that fit. It takes about five minutes.", a:[["Start now","go:startbiz"]] }; } }
  ];
  /* ---------- shared with the site-wide Gigi (same origin) ---------- */
  window.GM_GIGI = {
    think: function(t){ try { return think(t); } catch (e) { return null; } },
    context: function(){
      var s = null; try { s = sector(); } catch (_) {}
      var st = $c("inState"), d = $c("inDistrictSearch");
      return { business: s ? s.title : null, state: (st && st.value) || null, district: (d && d.value) || null, name: myName() };
    },
    help: HELP
  };

  /* ---------- drawing ---------- */
  var log = $c("gmChatLog");
  function bubble(m, i, last){
    var cls = m.w==="me"?"me":m.w==="team"?"team":m.w==="sys"?"sys":"bot";
    var acts = (last && m.a && m.a.length) ? '<div class="ch-acts">'+m.a.map(function(a){ return '<button type="button" data-act="'+E(a[1])+'">'+E(a[0])+'</button>'; }).join("")+'</div>' : "";
    var cites = (m.c && m.c.length) ? '<div class="ch-acts" aria-label="Sources">'+m.c.map(function(c){
      var st = 'style="font-size:12px;text-decoration:none"', lab = "["+c.n+"] "+E(c.title);
      if(c.url) return '<a '+st+' href="'+E(c.url)+'" target="_blank" rel="noopener noreferrer" title="'+E(c.detail||"")+'">'+lab+'</a>';
      if(c.type==="LISTING") return '<button type="button" '+st+' data-act="go:invest" title="'+E(c.detail||"")+'">'+lab+'</button>';
      return '<span '+st+' title="'+E(c.detail||"")+'">'+lab+' (Census 2011)</span>';
    }).join("")+'</div>' : "";
    return '<div class="ch-m '+cls+'">'+(cls==="team"?"<small>GRAMMIND team</small>":"")+md(m.t)+cites+acts+'</div>';
  }
  function draw(){
    var lastBot = -1; S.log.forEach(function(m,i){ if(m.w==="bot") lastBot=i; });
    log.innerHTML = S.log.map(function(m,i){ return bubble(m,i,i===lastBot); }).join("");
    log.scrollTop = log.scrollHeight;
    var team = S.mode==="team", pend = S.log.length && S.queue.length;
    $c("gmChatMode").hidden = !team;
    $c("gmChatMode").textContent = "A person will reply here. Your messages go to the GRAMMIND team until then.";
    $c("gmChatSub").textContent = team ? "Waiting for the GRAMMIND team" : "GRAMMIND helper · replies instantly";
    $c("gmChatIn").placeholder = team ? "Write to the team…" : "Ask Gigi anything…";
    $c("gmChatCount").textContent = team ? "" : (S.n ? "Gigi answers "+LIMIT+" messages, then a person takes over · "+Math.min(S.n,LIMIT)+" of "+LIMIT+" used" : "");
    var chips = team ? [] : [["Can my business repay?","can my business repay"],["Which schemes fit me?","schemes"],["Tell me about PMEGP","tell me about PMEGP"],["Calculate EMI","emi"],["What is DSCR?","what is dscr"],["Talk to a person","talk to a person"]];
    $c("gmChatChips").innerHTML = chips.map(function(c){ return '<button type="button" data-say="'+E(c[1])+'">'+E(c[0])+'</button>'; }).join("");
  }
  function push(m){ m.ts = Date.now(); S.log.push(m); save(); draw(); }
  function typing(cb){
    var d = document.createElement("div"); d.className="ch-typing"; d.innerHTML="<i></i><i></i><i></i>"; log.appendChild(d); log.scrollTop=log.scrollHeight;
    setTimeout(function(){ d.remove(); cb(); }, 450 + Math.random()*350);
  }

  /* ---------- saving questions for a person ---------- */
  function contextLine(){
    var s = sector(), recent = S.log.filter(function(m){return m.w==="me";}).slice(-4,-1).map(function(m){return m.t;}).join(" | ");
    return ["Business: "+(s?s.title:"-"), "Place: "+(place()||"-"), recent?"Earlier: "+recent:""].filter(Boolean).join(" · ");
  }
  function sendToTeam(q){
    var body = { question:q, name:myName(), context:contextLine() };
    if(typeof API!=="undefined" && API.online){
      return API.call("POST","/api/chat/questions",body).then(function(){ return true; }).catch(function(){ S.queue.push(body); save(); return false; });
    }
    S.queue.push(body); save(); return Promise.resolve(false);
  }
  function flush(){
    if(!S.queue.length || typeof API==="undefined" || !API.online) return;
    var q = S.queue.slice(); S.queue = []; save();
    q.forEach(function(b){ API.call("POST","/api/chat/questions",b).catch(function(){ S.queue.push(b); save(); }); });
  }
  function handOff(q, reason){
    S.mode = "team"; save();
    sendToTeam(q).then(function(ok){
      push({ w:"bot", t: reason + (ok ? "\n\nI've saved your question for the GRAMMIND team. **A person will reply right here**, usually within a working day. Until then, your messages go straight to them."
                                       : "\n\nI've kept your question on this device. It will reach the GRAMMIND team as soon as you're back online, and a person will reply right here.") });
    });
  }

  /* ---------- verified answers: schemes, listings and Census figures, each with its source ---------- */
  function askServer(text){
    if(typeof API==="undefined" || !API.online) return Promise.resolve(null);
    var dist = $c("inDistrictSearch"), st = $c("inState");
    return API.call("POST","/api/chat/ask",{ question:text, state:(st&&st.value)||null, district:(dist&&dist.value)||null })
      .then(function(a){ return a && a.grounded ? a : null; }).catch(function(){ return null; });
  }

  /* ---------- a message from the person using the app ---------- */
  function say(text){
    text = String(text||"").trim().slice(0,500); if(!text) return;
    push({ w:"me", t:text });
    if(S.mode==="team"){
      sendToTeam(text).then(function(ok){ push({ w:"sys", t: ok ? "Sent to the team" : "Saved on this device, will send when online" }); });
      return;
    }
    S.n++; save();
    var r = think(text);
    var calc = /emi|repay|dscr|break.?even|surplus/i.test(text);   // calculations stay with the built-in answers
    var srv = ((r && r.human) || calc) ? Promise.resolve(null) : askServer(text);
    srv.then(function(a){ typing(function(){
      if(r && r.human){ handOff(text, "Sure, I'll get a person for you."); return; }
      if(a && (a.specific || !r)){
        push({ w:"bot", t:a.answer, a:[], c:a.citations });
        if(S.n>=LIMIT){ S.mode="team"; save(); push({ w:"sys", t:"That was message "+LIMIT+". From here a person from the GRAMMIND team will reply to you." }); }
        return;
      }
      if(r){
        push({ w:"bot", t:r.t, a:r.a||[] });
        if(r.go && typeof go==="function") go(r.go);
        if(S.n>=LIMIT){ S.mode="team"; save(); push({ w:"sys", t:"That was message "+LIMIT+". From here a person from the GRAMMIND team will reply to you." }); }
        return;
      }
      if(S.n>=LIMIT){ handOff(text, "I'm not sure about that one, and we've talked for "+LIMIT+" messages."); return; }
      push({ w:"bot", t:"I'm not sure about that yet. Try asking another way, or I can pass it to a person.", a:[["Ask a person","human:"+text],["What can you do?","ask:what can you do"]] });
    }); });
  }

  /* ---------- replies from the team ---------- */
  var unread = 0;
  function poll(){
    if(typeof API==="undefined" || !API.online) return;
    flush();
    API.call("GET","/api/chat/mine").then(function(rows){
      var got = false;
      (rows||[]).forEach(function(r){
        if(r.status==="ANSWERED" && r.answer && !S.seen[r.id+":"+r.answered_at]){
          S.seen[r.id+":"+r.answered_at] = 1; got = true;
          S.log.push({ w:"team", t:"About “"+r.question.slice(0,80)+(r.question.length>80?"…":"")+"”:\n"+r.answer, ts:Date.now() });
        }
      });
      if(got){
        if(S.mode==="team"){ S.mode="ai"; S.n=0; S.log.push({ w:"sys", t:"The team replied. Gigi is back to answer you instantly.", ts:Date.now() }); }
        save(); draw();
        if($c("gmChat").hidden){ unread++; $c("gmChatDot").textContent=unread; $c("gmChatDot").hidden=false; }
        if($c("gmChat").hidden){ var cb=$c("gmChatBtn"); cb.classList.remove("wig"); void cb.offsetWidth; cb.classList.add("wig"); setTimeout(function(){cb.classList.remove("wig");},2300); }
      }
    }).catch(function(){});
  }

  /* ---------- wiring ---------- */
  function open(v){
    $c("gmChat").hidden = !v; $c("gmChatBtn").setAttribute("aria-expanded", String(v));
    if(v){
      unread = 0; $c("gmChatDot").hidden = true;
      if(!S.log.length) push({ w:"bot", t:"Namaste! I'm **Gigi**, your GRAMMIND helper. Ask me about loans, EMI, schemes or how to use the app.", a:[] });
      draw(); setTimeout(function(){ $c("gmChatIn").focus(); }, 50); poll();
    } else $c("gmChatBtn").focus();
  }
  $c("gmChatBtn").addEventListener("click", function(){ open($c("gmChat").hidden); });
  $c("gmChatClose").addEventListener("click", function(){ open(false); });
  document.addEventListener("keydown", function(e){ if(e.key==="Escape" && !$c("gmChat").hidden) open(false); });
  $c("gmChatForm").addEventListener("submit", function(e){ e.preventDefault(); var i=$c("gmChatIn"); say(i.value); i.value=""; });
  $c("gmChat").addEventListener("click", function(e){
    var b = e.target.closest("[data-say],[data-act]"); if(!b) return;
    if(b.dataset.say){ say(b.dataset.say==="emi" ? "EMI" : b.dataset.say); return; }
    var a = b.dataset.act, k = a.split(":")[0], v = a.slice(k.length+1);
    if(k==="go" && typeof go==="function") go(v);
    else if(k==="ask") say(v);
    else if(k==="human"){ push({ w:"me", t:"Ask a person" }); handOff(v, "Okay, passing this to a person."); }
    else if(k==="do"){ try{ if(v==="theme") toggleTheme(); if(v==="text") toggleBigText(); }catch(_){} }
  });
  draw();
  setInterval(poll, 20000); setTimeout(poll, 2500);
  window.gmChat = { open:function(){ open(true); }, say:say, state:function(){ return S; } };
})();
