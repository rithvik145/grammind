/* Embedded mode: tell the site which page is showing, and let it switch pages. */
(function(){
  if (!window.GM_EMBED) return;
  var inner = window.go;
  var post = function(m){ try { window.parent.postMessage(m, location.origin); } catch (_) {} };
  window.go = function(page){
    if (page === "invest" || page === "funding") { post({ type:"gm-nav", route: page === "invest" ? "/market" : "/interests" }); return; }
    inner(page);
    post({ type:"gm-page", page: page });
  };
  window.addEventListener("message", function(e){
    if (e.origin !== location.origin || !e.data) return;
    var d = e.data;
    if (d.type === "gm-go") {
      var cur = (document.querySelector(".page.active") || {}).id;
      if (cur !== "page-" + d.page) inner(d.page);
      window.scrollTo(0, 0);
    } else if (d.type === "gm-role") {
      try { showRolePicker(); } catch (_) {}
    } else if (d.type === "gm-do") {
      try { if (d.what === "theme") toggleTheme(); else if (d.what === "text") toggleBigText(); else if (d.what === "profile") openProfile("ent"); else if (d.what === "help") openHelp(); } catch (_) {}
    }
  });
  post({ type:"gm-ready" });
})();
