/* Les Perles hors réseau. L'appli vient du réseau quand il répond (une mise à jour arrive toute seule), sinon du
   téléphone ; une voix entendue une fois reste sur le téléphone. */
var N = 1, APPLI = 'perles-appli-' + N, VOIX = 'perles-voix-1'; // N : le même que les « ?v= » d'index.html (le site garde ses fichiers 4 h en cache)
var BASE = ['./', 'app.css?v=' + N, 'app.js?v=' + N, 'dessins.js?v=' + N, 'moteur.js?v=' + N, 'voix.js?v=' + N, 'voix/liste.js?v=' + N, 'fredoka.woff2', 'manifest.json', 'icones/icone-192.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(APPLI).then(function (c) { return c.addAll(BASE); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (l) {
    // seulement les anciennes réserves des Perles : le reste du site a les siennes
    return Promise.all(l.filter(function (k) { return k.indexOf('perles-') === 0 && k !== APPLI && k !== VOIX; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
function garder(nom, demande, reponse) {
  if (reponse && reponse.status === 200) { var copie = reponse.clone(); caches.open(nom).then(function (c) { c.put(demande, copie); }).catch(function () { /* plus de place : tant pis */ }); }
  return reponse;
}
self.addEventListener('fetch', function (e) {
  var r = e.request;
  if (r.method !== 'GET' || r.url.indexOf(self.registration.scope) !== 0) return;
  if (/\.m4a$/.test(r.url)) {
    e.respondWith(caches.match(r).then(function (c) { return c || fetch(r).then(function (x) { return garder(VOIX, r, x); }); }));
    return;
  }
  e.respondWith(new Promise(function (oui, non) {
    // un réseau qui traîne plus de 3 secondes ne bloque pas l'enfant
    var fini = false, secours = function () { return caches.match(r, { ignoreSearch: true }).then(function (c) { if (c && !fini) { fini = true; oui(c); } return c; }); };
    var minuteur = setTimeout(secours, 3000);
    fetch(r).then(function (x) { clearTimeout(minuteur); garder(APPLI, r, x); if (!fini) { fini = true; oui(x); } },
      function (err) { clearTimeout(minuteur); secours().then(function (c) { if (!c && !fini) non(err); }); });
  }));
});
