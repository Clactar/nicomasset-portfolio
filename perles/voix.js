/* La voix des Perles, version web. Même règle que l'iPad (Dit.swift) : chaque phrase a son fichier, nommé par
   l'empreinte de son texte ; sinon ses morceaux s'enchaînent (nombres et bouts de texte) ; sinon la voix du téléphone.
   Les fichiers présents sont listés dans voix/liste.js (fabriqué par web/outils/voix.js). */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique(racine);
  else racine.Voix = fabrique(racine);
})(this, function (racine) {
  'use strict';

  /** « 8 + 5 = ? » devient « 8 plus 5, combien ? ». */
  function normaliser(t) {
    return t.replace(/= \?/g, ', combien ?').replace(/\+ \?/g, 'plus combien').replace(/\+/g, ' plus ').replace(/−/g, ' moins ')
      .replace(/=/g, ' égale ').replace(/\s+/g, ' ').replace(/ ,/g, ',').replace(/ \./g, '.').trim();
  }

  /** FNV-1a sur 64 bits, en quatre tranches de 16 bits (BigInt n'existe pas sur les vieux téléphones). */
  function cle(texte) {
    var o = unescape(encodeURIComponent(texte)), h = [0x2325, 0x8422, 0x9ce4, 0xcbf2], p = [0x01b3, 0, 0x0100, 0];
    for (var i = 0; i < o.length; i++) {
      h[0] ^= o.charCodeAt(i);
      var r = [0, 0, 0, 0], retenue = 0;
      for (var k = 0; k < 4; k++) {
        var s = retenue;
        for (var j = 0; j <= k; j++) s += h[j] * p[k - j];
        r[k] = s % 65536; retenue = Math.floor(s / 65536);
      }
      h = r;
    }
    return h.reverse().map(function (x) { return ('000' + x.toString(16)).slice(-4); }).join('');
  }

  var FEMININS = /^ *(perles?|dizaines?|unités?|centaines?)(?![a-zà-ÿ])/i;
  function pause(s) { var c = s.replace(/ +$/, '').slice(-1); return c && '.!?'.indexOf(c) >= 0 ? 0.32 : c && ',:;'.indexOf(c) >= 0 ? 0.14 : 0; }

  /** Le découpage d'une phrase sans fichier entier : nombres et textes, chacun suivi du silence de sa ponctuation. */
  function morceaux(t) {
    var l = [], re = /[0-9]+/g, fin = 0, m;
    function ajoute(texte, p) { l.push({ texte: texte, pause: p, cle: cle('morceau:' + texte) }); }
    function entre(brut) {
      var tete = /^[ .,:;!?]*/.exec(brut)[0], corps = brut.slice(tete.length).trim();
      if (tete && l.length) l[l.length - 1].pause = Math.max(l[l.length - 1].pause, pause(tete));
      if (corps) ajoute(corps, pause(corps));
    }
    while ((m = re.exec(t))) {
      entre(t.slice(fin, m.index));
      fin = m.index + m[0].length;
      var n = Number(m[0]);
      ajoute('#' + n + (n % 10 === 1 && [11, 71, 91].indexOf(n % 100) < 0 && FEMININS.test(t.slice(fin)) ? 'f' : ''), 0);
    }
    entre(t.slice(fin));
    return l;
  }

  /** Les fichiers d'une phrase, chacun suivi de son silence ; null s'il en manque un. */
  function fichiers(texte, existe) {
    var t = normaliser(texte), k = cle(t);
    if (existe(k)) return [{ cle: k, pause: 0 }];
    var l = morceaux(t);
    return l.length && l.every(function (m) { return existe(m.cle); }) ? l.map(function (m) { return { cle: m.cle, pause: m.pause }; }) : null;
  }

  /* ---------- la lecture, dans le navigateur ---------- */
  var ctx = null, enCours = [], tour = 0, tampons = {}, ordre = [], derniere = '', muet = false, manques = [];
  function present(k) { return !!(racine.VOIX_PRESENTES && racine.VOIX_PRESENTES[k]); }
  function adresse(k) { return 'voix/' + k + '.m4a'; }

  /** À appeler dans un toucher : les téléphones refusent tout son avant le premier geste. */
  function reveiller() {
    var C = racine.AudioContext || racine.webkitAudioContext;
    if (!ctx && C) { try { ctx = new C(); } catch (e) { ctx = null; } }
    if (ctx && ctx.state === 'suspended' && ctx.resume) ctx.resume();
  }
  function taire() {
    tour++;
    enCours.forEach(function (s) { try { s.stop(); } catch (e) { /* déjà finie */ } });
    enCours = [];
    if (racine.speechSynthesis) racine.speechSynthesis.cancel();
  }
  function charger(k) {
    if (tampons[k]) return Promise.resolve(tampons[k]);
    return racine.fetch(adresse(k)).then(function (r) { if (!r.ok) throw new Error('voix absente'); return r.arrayBuffer(); })
      .then(function (d) { return new Promise(function (oui, non) { var p = ctx.decodeAudioData(d, oui, non); if (p && p.catch) p.catch(function () { /* déjà traité par « non » */ }); }); })
      .then(function (b) {
        tampons[k] = b; ordre.push(k);
        if (ordre.length > 60) delete tampons[ordre.shift()]; // la mémoire d'un petit téléphone
        return b;
      });
  }
  function voixDuTelephone(t) {
    if (!racine.speechSynthesis || !racine.SpeechSynthesisUtterance) return;
    var u = new racine.SpeechSynthesisUtterance(normaliser(t)); u.lang = 'fr-FR'; u.rate = 0.95;
    racine.speechSynthesis.speak(u);
  }

  /** Dit une phrase. `sinon` : la phrase de repli quand elle n'a pas de fichier (un prénom inconnu). */
  function dire(texte, sinon, apres) {
    var f = fichiers(texte, present);
    if (!f && sinon) { texte = sinon; f = fichiers(texte, present); }
    derniere = texte;
    if (!f) manques.push(texte);
    taire();
    if (muet) return;
    if (!f || !ctx) { voixDuTelephone(texte); return; }
    var moi = tour, prevu = (racine.performance ? racine.performance.now() : 0) + (apres || 0) * 1000;
    Promise.all(f.map(function (x) { return charger(x.cle); })).then(function (l) {
      if (moi !== tour) return; // l'enfant est déjà passé à la suite
      var t = ctx.currentTime + 0.02 + Math.max(0, prevu - (racine.performance ? racine.performance.now() : 0)) / 1000;
      l.forEach(function (b, i) {
        var s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(t); enCours.push(s);
        t += b.duration + f[i].pause;
      });
    }).catch(function () { if (moi === tour) voixDuTelephone(texte); });
  }

  /** Va chercher à l'avance les fichiers d'une séance, l'un après l'autre : la voix part sans attendre le réseau. */
  function preparer(textes) {
    if (!racine.fetch || muet) return;
    var vus = {}, file = [];
    textes.forEach(function (t) { (fichiers(t, present) || []).forEach(function (x) { if (!vus[x.cle]) { vus[x.cle] = true; file.push(x.cle); } }); });
    (function suite() { var k = file.shift(); if (k) racine.fetch(adresse(k)).then(suite, function () { /* hors réseau : la voix du téléphone prendra le relais */ }); })();
  }

  /** La cloche douce de fin de séance ; rend le temps à laisser avant de parler. */
  function cloche() {
    if (!ctx || muet) return 0;
    var t0 = ctx.currentTime + 0.02;
    [[523.3, 0, 0.22, 0.16], [659.3, 0.10, 0.22, 0.16], [784, 0.20, 0.24, 0.17], [1046.5, 0.30, 0.34, 0.19]].forEach(function (n) {
      var o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + n[1];
      o.frequency.value = n[0]; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(n[3], t + 0.006); g.gain.exponentialRampToValueAtTime(0.0005, t + n[2]);
      o.start(t); o.stop(t + n[2] + 0.02);
    });
    return 0.7;
  }

  return { normaliser: normaliser, cle: cle, morceaux: morceaux, fichiers: fichiers, reveiller: reveiller, dire: dire, taire: taire, preparer: preparer, cloche: cloche,
    redire: function () { dire(derniere); }, muet: function (m) { muet = m; if (m) taire(); }, manques: manques, derniere: function () { return derniere; } };
});
