// Public pages start fetching the library while the app code downloads; the desk doesn't need it.
// Kept as a separate file (not inline) so the Content-Security-Policy can forbid inline scripts.
(function () {
  var meta = document.querySelector('meta[name="nn-api"]');
  var api = meta ? meta.getAttribute("content") || "" : "";
  if (api.indexOf("http") !== 0 || /\/desk(\/|$)/.test(location.pathname)) return;
  var l = document.createElement("link");
  l.rel = "preload";
  l.as = "fetch";
  l.crossOrigin = "anonymous";
  l.href = api + "/functions/v1/api/v1/public/site";
  document.head.appendChild(l);
})();
