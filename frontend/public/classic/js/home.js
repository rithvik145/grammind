/* ===== v3 home: living sprout + who needs support ===== */
function sproutUpdate(){
  var svg=document.getElementById("sprout"); if(!svg) return;
  var l=null; try{ l = typeof getListing==="function" ? getListing() : null; }catch(_){}
  var key = (l && l.decisionKey) || "go";
  var msg = {
    go:"Your plant is healthy. Your business can repay its loan.",
    modify:"The plant is a bit thirsty. Your loan is tight. Cut costs or borrow less.",
    risk:"The plant is wilting. Your loan may not be repaid yet. Let's fix the numbers."
  }[key];
  if(!l) msg = "This plant shows your business. Analyze yours and watch it grow.";
  svg.setAttribute("data-state", key);
  var cap = document.getElementById("plantCap");
  if(!cap){
    cap = document.createElement("p"); cap.id="plantCap"; cap.className="plant-cap"; cap.setAttribute("aria-live","polite");
    var fig = svg.closest("figure"); if(fig) fig.appendChild(cap);
  }
  cap.textContent = msg;
  if(!svg._tapBound){
    svg._tapBound = true;
    svg.style.cursor = "pointer";
    svg.addEventListener("click", function(){
      svg.classList.remove("dance"); void svg.getBoundingClientRect(); svg.classList.add("dance");
      var c = document.getElementById("plantCap"); if(c) c.textContent = (l && l.businessType ? l.businessType+": " : "") + ({go:"Growing well!",modify:"Needs a little more care.",risk:"Time to rethink the loan."}[key] || "Analyze your business to see it grow.");
    });
    svg.addEventListener("animationend", function(){ svg.classList.remove("dance"); });
  }
}
function renderHomeSeeking(){
  try{ sproutUpdate(); }catch(_){}
  var box=document.getElementById("homeSeek"); if(!box||typeof allListings!=="function") return;
  var list=[]; try{ list=allListings().slice(0,3); }catch(_){}
  if(!list.length){ box.innerHTML='<p class="note">No business has asked for support yet. Be the first: analyze your business and share it.</p>'; return; }
  var lbl={go:"Safe to fund",modify:"Needs changes",risk:"High risk"};
  box.innerHTML=list.map(function(l){
    var k=l.decisionKey||"modify", place=[l.village,l.district,l.state].filter(Boolean).join(", ");
    return '<button type="button" class="sk" onclick="go(\'invest\')"><span class="t">'+esc(l.businessType||"Business")+'</span><span class="w">'+esc(place)+'</span>'
      +'<span class="need"><span><span class="w">Needs </span><b>₹'+Math.round(l.fundingRequired||0).toLocaleString("en-IN")+'</b></span><span class="chip '+esc(k)+'">'+(lbl[k]||k)+'</span></span></button>';
  }).join("");
}
(function(){
  ["qcSales","qcCost","qcEmi"].forEach(function(id){ var e=document.getElementById(id); if(e) e.addEventListener("input",sproutUpdate); });
  sproutUpdate(); renderHomeSeeking(); setTimeout(renderHomeSeeking,1500);
})();
