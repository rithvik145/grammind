/*
 * Where the GRAMMIND API lives. Empty means "this same site", which is how the backend serves the pages
 * (Render, Docker, local dev with the proxy). The GitHub Pages build replaces the value with the backend's
 * address, because Pages only hosts files.
 */
window.GM_API_BASE = '';

/* With a separate backend, send every "/api/..." request of the plain-script pages there. */
(function () {
  var base = window.GM_API_BASE;
  if (!base || !window.fetch) return;
  var raw = window.fetch.bind(window);
  window.fetch = function (input, init) {
    if (typeof input === 'string' && input.indexOf('/api/') === 0) input = base + input;
    return raw(input, init);
  };
})();
