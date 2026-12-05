/* GM intro: plays on page load and again every time the user returns to Home */

function showRolePicker(){
  if(document.getElementById("rolePick")) return;
  var d=document.createElement("div"); d.id="rolePick"; d.setAttribute("role","dialog"); d.setAttribute("aria-modal","true"); d.setAttribute("aria-label","Choose how you will use GRAMMIND");
  d.innerHTML='<div class="rp-in">'
   +'<div class="bubble">Meow! I am Gigi. Who are you?</div>'
   +'<svg class="cat" id="rpCat" viewBox="0 0 200 190" aria-hidden="true"><g class="bob">'
   +'<g class="tail"><path d="M150 160C188 160 194 118 170 108C162 104 156 116 166 122" fill="none" stroke="#F6B24A" stroke-width="13" stroke-linecap="round"/></g>'
   +'<ellipse cx="100" cy="158" rx="46" ry="30" fill="#F6B24A"/><ellipse cx="100" cy="164" rx="28" ry="20" fill="#FFF4DA"/>'
   +'<g class="earL"><path d="M48 74L44 16L94 52Z" fill="#F6B24A"/><path d="M58 60L56 32L82 50Z" fill="#FF9EB0"/></g>'
   +'<g class="earR"><path d="M152 74L156 16L106 52Z" fill="#F6B24A"/><path d="M142 60L144 32L118 50Z" fill="#FF9EB0"/></g>'
   +'<path d="M96 42Q98 14 112 22Q104 28 104 42Z" fill="#F6B24A"/>'
   +'<ellipse cx="100" cy="92" rx="60" ry="52" fill="#F6B24A"/>'
   +'<path d="M100 44v12M86 48l4 10M114 48l-4 10" stroke="#C7780F" stroke-width="4" stroke-linecap="round"/>'
   +'<ellipse cx="60" cy="110" rx="9" ry="6" fill="#FF8FA3" opacity=".75"/><ellipse cx="140" cy="110" rx="9" ry="6" fill="#FF8FA3" opacity=".75"/>'
   +'<g class="eyes"><ellipse cx="78" cy="94" rx="15" ry="19" fill="#1D2257"><animate attributeName="ry" values="19;19;2;19;19" dur="4s" repeatCount="indefinite" keyTimes="0;.9;.93;.96;1"/></ellipse><ellipse cx="122" cy="94" rx="15" ry="19" fill="#1D2257"><animate attributeName="ry" values="19;19;2;19;19" dur="4s" repeatCount="indefinite" keyTimes="0;.9;.93;.96;1"/></ellipse>'
   +'<circle cx="83" cy="86" r="6" fill="#fff"/><circle cx="73" cy="101" r="3" fill="#fff"/><circle cx="127" cy="86" r="6" fill="#fff"/><circle cx="117" cy="101" r="3" fill="#fff"/></g>'
   +'<path d="M97 110L103 110L100 114Z" fill="#E0685F"/>'
   +'<path d="M92 118Q96 124 100 118Q104 124 108 118" stroke="#1D2257" stroke-width="2.5" fill="none" stroke-linecap="round"/>'
   +'<path d="M48 112L24 108M48 118L24 122M152 112L176 108M152 118L176 122" stroke="#1D2257" stroke-width="2" stroke-linecap="round"/>'
   +'<ellipse cx="78" cy="184" rx="18" ry="8" fill="#FFF4DA"/><ellipse cx="122" cy="184" rx="18" ry="8" fill="#FFF4DA"/>'
   +'<g class="paw"><rect x="36" y="128" width="16" height="40" rx="8" fill="#F6B24A"/><ellipse cx="44" cy="128" rx="10" ry="9" fill="#FFF4DA"/></g>'
   +'<g class="spk"><path d="M168 40l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="#F6C445"/><path d="M28 60l2 6 6 2-6 2-2 6-2-6-6-2 6-2z" fill="#F6C445"/></g>'
   +'</g></svg>'
   +'<h2>How will you use GRAMMIND?</h2>'
   +'<div class="opts">'
   +'<button type="button" class="opt biz" data-role="biz"><span class="em"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21v-9"/><path d="M12 12C12 8.5 9.5 6 5 6c0 4 2.8 6 7 6z"/><path d="M12 10c0-3.2 2.4-5.5 7-5.5 0 3.8-2.6 5.5-7 5.5z"/><path d="M7 21h10"/></svg></span><b>I have a business</b><span>Check if my business can repay a loan</span></button>'
   +'<button type="button" class="opt inv" data-role="inv"><span class="em inv"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="6" rx="7" ry="3"/><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6"/><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/></svg></span><b>I am an investor</b><span>Back a rural business</span></button>'
   +'</div><button type="button" class="skip" data-role="skip">Skip for now</button></div>';
  document.body.appendChild(d);
  var first=d.querySelector(".opt"); if(first) first.focus();

  var cat=d.querySelector("#rpCat"), eyes=d.querySelector(".eyes"), bub=d.querySelector(".bubble");
  var talk=["Purr... pick one!","Meow! Tap a button!","Mrrp? Business or investor?","I am Gigi. Nice to meet you!"], ti=0;
  function look(x,y){ var r=cat.getBoundingClientRect(), cx=r.left+r.width/2, cy=r.top+r.height*0.42;
    var dx=Math.max(-1,Math.min(1,(x-cx)/220)), dy=Math.max(-1,Math.min(1,(y-cy)/220));
    eyes.style.transform="translate("+(dx*5).toFixed(1)+"px,"+(dy*4).toFixed(1)+"px)"; }
  d.addEventListener("pointermove",function(e){ look(e.clientX,e.clientY); });
  d.querySelectorAll(".opt").forEach(function(o){ o.addEventListener("pointerenter",function(){ var r=o.getBoundingClientRect(); look(r.left+r.width/2,r.top+r.height/2); }); o.addEventListener("focus",function(){ var r=o.getBoundingClientRect(); look(r.left+r.width/2,r.top+r.height/2); }); });
  cat.addEventListener("click",function(){ cat.classList.remove("hop"); void cat.getBoundingClientRect(); cat.classList.add("hop");
    bub.textContent=talk[ti++%talk.length]; bub.classList.remove("pop"); void bub.offsetWidth; bub.classList.add("pop"); });
  d.addEventListener("click",function(e){
    var b=e.target.closest("[data-role]"); if(!b) return;
    var r=b.getAttribute("data-role"); d.remove();
    try{
      if(r==="biz"){ if(typeof go==="function") go("startbiz"); }
      else if(r==="inv"){ if(typeof go==="function") go("startinv"); }
    }catch(_){}
  });
}
function playGmIntro(openProfileAfter){
  if(document.getElementById("gmIntro")) return;                       /* already playing */
  var tpl=document.getElementById("gmIntroTpl"); if(!tpl) return;
  var el=tpl.content.firstElementChild.cloneNode(true);                /* fresh copy => animation restarts */
  document.body.appendChild(el);
  var done=false, shown=false;
  function showProfile(){
    if(!openProfileAfter||shown) return; shown=true;
    try{ showRolePicker(); }catch(_){}
  }
  function close(){ if(done) return; done=true; el.style.transition="opacity .35s"; el.style.opacity="0";
    setTimeout(function(){ el.remove(); showProfile(); },380); }
  el.addEventListener("click",close);
  function onKey(e){ if(!el.parentNode){ document.removeEventListener("keydown",onKey); return; }
    if(!done && (e.key==="Escape"||e.key==="Enter"||e.key===" ")) close(); }
  document.addEventListener("keydown",onKey);
  setTimeout(function(){ if(!done){ done=true; showProfile(); } },4500);   /* animation finished */
  setTimeout(function(){ if(el.parentNode) el.remove(); },5200);
}
if (!window.GM_EMBED) playGmIntro(true);
