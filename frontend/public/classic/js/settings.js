/* ===== Theme, text size, quick loan check ===== */
function applyThemeButton(){
  var dark=document.documentElement.getAttribute("data-theme")==="dark", b=document.getElementById("btnTheme");
  if(b){ b.innerHTML=dark?"&#9728;":"&#9790;"; b.setAttribute("aria-label",dark?"Switch to light theme":"Switch to dark theme"); b.title=dark?"Switch to light theme":"Switch to dark theme"; }
}
function toggleTheme(){
  var next=document.documentElement.getAttribute("data-theme")==="dark"?"light":"dark";
  document.documentElement.setAttribute("data-theme",next);
  try{ localStorage.setItem("gm_theme",next); }catch(_){}
  applyThemeButton();
}
function toggleBigText(){
  var d=document.documentElement, big=d.getAttribute("data-text")!=="large";
  if(big) d.setAttribute("data-text","large"); else d.removeAttribute("data-text");
  try{ localStorage.setItem("gm_text",big?"large":"normal"); }catch(_){}
  var b=document.getElementById("btnText"); if(b) b.setAttribute("aria-pressed",String(big));
}
var qcLast="";
function qcUpdate(){
  var num=function(id){ var e=document.getElementById(id); return Math.max(0,parseFloat(e&&e.value)||0); };
  var sales=num("qcSales"), cost=num("qcCost"), emi=num("qcEmi"), left=sales-cost;
  var fmt=function(n){ return "\u20B9"+Math.round(n).toLocaleString("en-IN"); };
  var key,msg,ratio=emi>0?left/emi:null;
  if(left<=0){ key="risk"; msg="Costs are higher than sales, so nothing is left to repay a loan."; }
  else if(emi<=0){ key="go"; msg="No loan payment entered. You keep "+fmt(left)+" each month."; }
  else if(ratio>=1.25){ key="go"; msg="What is left covers the EMI "+ratio.toFixed(1)+" times. Repayment looks comfortable."; }
  else if(ratio>=1){ key="modify"; msg="What is left only just covers the EMI. Cut costs or borrow less."; }
  else { key="risk"; msg="What is left covers only "+Math.round(ratio*100)+"% of the EMI. Borrow less or raise sales."; }
  var label=({go:"dec_go",modify:"dec_mod",risk:"dec_risk"})[key];
  var text=(typeof t==="function")?t(label):label;
  var st=document.getElementById("qcStamp"), set=function(id,v){ var e=document.getElementById(id); if(e) e.textContent=v; };
  set("qcSurplus",left<0?"-"+fmt(-left):fmt(left));
  set("qcRatio",ratio===null?"No EMI":(left<=0?"0x":ratio.toFixed(1)+"x"));
  set("qcMsg",msg);
  if(st){
    st.textContent=text; st.className="stamp "+key;
    if(qcLast!==key){ void st.offsetWidth; st.classList.add("pop"); }
    qcLast=key;
  }
}
(function(){
  ["qcSales","qcCost","qcEmi"].forEach(function(id){ var e=document.getElementById(id); if(e) e.addEventListener("input",qcUpdate); });
  var l=document.getElementById("langSelect"); if(l) l.addEventListener("change",function(){ qcLast=""; qcUpdate(); });
  applyThemeButton();
  var b=document.getElementById("btnText"); if(b && document.documentElement.getAttribute("data-text")==="large") b.setAttribute("aria-pressed","true");
  qcUpdate();
})();
