// Public pages start fetching the library while the app code downloads; the desk doesn't need it.
// Kept as a separate file (not inline) so the Content-Security-Policy can forbid inline scripts.
// Loaded async: a Content-Security-Policy <meta> turns off Chrome's preload scanner, so a blocking
// script here would hold back the app code and styles until it had run. Pages that are always
// public carry the preload in their HTML already (data-nn-site); this covers 404.html, which serves
// both deep public links and the desk.
(function () {
  if (document.querySelector("link[data-nn-site]")) return;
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
