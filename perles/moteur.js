/* Les Perles, version web : le moteur des additions (A1 à A16), sans interface.
   Portage de Moteur/Sources/PerlesMoteur (Swift), qui reste la référence : web/tests/moteur.test.js rejoue ce que
   le moteur Swift répond (web/tests/reference.json, fabriqué par `swift run perles-reference`).
   Écrit pour de vieux navigateurs Android : rien au-delà d'ES2015 (contrôle : web/tests/compatibilite.test.js). */
(function (racine, fabrique) {
  if (typeof module === 'object' && module.exports) module.exports = fabrique();
  else racine.Moteur = fabrique();
})(this, function () {
  'use strict';

  /* ---------- le hasard : remplaçable par les tests ---------- */
  var alea = Math.random;
  function entre(min, max) { return min + Math.floor(alea() * (max - min + 1)); }
  function pile() { return alea() < 0.5; }
  function melanger(l) {
    var t = l.slice();
    for (var i = t.length - 1; i > 0; i--) { var j = entre(0, i), x = t[i]; t[i] = t[j]; t[j] = x; }
    return t;
  }

  /* ---------- un calcul a + b ---------- */
  function calcul(a, b) { return { a: a, b: b }; }
  function cle(c) { return c.a + '+' + c.b; }
  function depuisCle(k) { var p = k.split('+'); return calcul(Number(p[0]), Number(p[1])); }
  function dansLaTable(c) { return c.a >= 0 && c.a <= 10 && c.b >= 0 && c.b <= 10; }
  function memes(x, y) { return !!x && !!y && x.a === y.a && x.b === y.b; }

  /* ---------- les jours, comptés depuis le 1er janvier 2001 (heure locale) ---------- */
  function jourDe(date) { return Math.round((Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(2001, 0, 1)) / 864e5); }
  /** 1 = dimanche … 7 = samedi. */
  function jourDeSemaine(n) { return ((n % 7) + 7 + 1) % 7 + 1; }
  function semaineDe(n) { return (n - (jourDeSemaine(n) + 5) % 7) / 7; }

  /* ---------- les paliers ---------- */
  function liste(remplir) {
    var l = [], vus = {};
    remplir(function (a, b) { var c = calcul(a, b), k = cle(c); if (!vus[k]) { vus[k] = true; l.push(c); } });
    return l;
  }
  function ajouterN(n) { return liste(function (f) { for (var a = 0; a <= 10 - n; a++) { f(a, n); f(n, a); } }); }
  function doubles(de, a) { return liste(function (f) { for (var x = de; x <= a; x++) f(x, x); }); }

  /* `aide` : la phrase lue par le parent quand il choisit le niveau. */
  var PALIERS = [
    { id: 'A1', titre: 'Ajouter 1', exemple: '4 + 1', faits: ajouterN(1), types: ['perles', 'eclair'], strategie: 'compter', trois: true },
    { id: 'A2', titre: 'Ajouter 2', exemple: '5 + 2', faits: ajouterN(2), types: ['perles', 'eclair'], strategie: 'compter', trois: true },
    { id: 'A3', titre: 'Les doubles', exemple: '3 + 3', faits: doubles(1, 5), types: ['perles', 'eclair'], strategie: 'doubles', trois: true },
    { id: 'A4', titre: 'Les amis de 10', exemple: '7 + 3', faits: liste(function (f) { for (var a = 0; a <= 10; a++) f(a, 10 - a); }), types: ['cache', 'perles', 'eclair'], strategie: 'amisDe10', astuce: 'amis10' },
    { id: 'A5', titre: 'Jusqu\'à 10', exemple: '3 + 5', faits: liste(function (f) { for (var a = 0; a <= 10; a++) for (var b = 0; b <= 10 - a; b++) f(a, b); }), types: ['eclair', 'perles', 'eclair'], strategie: 'compter' },
    { id: 'A6', titre: 'Ajouter 10', exemple: '10 + 4', faits: liste(function (f) { for (var a = 0; a <= 10; a++) { f(10, a); f(a, 10); } }), types: ['perles', 'eclair'], strategie: 'dizaine' },
    { id: 'A7', titre: 'Les grands doubles', exemple: '8 + 8', faits: doubles(6, 10), types: ['eclair'], strategie: 'doubles' },
    { id: 'A8', titre: 'Presque des doubles', exemple: '6 + 7', faits: liste(function (f) { for (var a = 1; a <= 9; a++) { f(a, a + 1); f(a + 1, a); } }), types: ['pasAPas', 'eclair'], strategie: 'presqueDoubles', astuce: 'presqueDoubles' },
    { id: 'A9', titre: 'Ajouter 9', exemple: '9 + 5', faits: liste(function (f) { for (var b = 2; b <= 9; b++) { f(9, b); f(b, 9); } }), types: ['pasAPas', 'eclair'], strategie: 'ajouterNeuf', astuce: 'ajouter9' },
    { id: 'A10', titre: 'Passer la dizaine', exemple: '8 + 5', faits: liste(function (f) { for (var a = 2; a <= 9; a++) for (var b = 2; b <= 9; b++) if (a + b > 10) f(a, b); }), types: ['eclair', 'pasAPas', 'perles'], strategie: 'passerLaDizaine', astuce: 'dizaine' },
    { id: 'A11', titre: 'Toute la table', exemple: '0 + 0 à 10 + 10', faits: liste(function (f) { for (var a = 0; a <= 10; a++) for (var b = 0; b <= 10; b++) f(a, b); }), types: ['eclair', 'cache', 'eclair'], strategie: 'compter' },
    { id: 'A12', titre: 'Ajouter des dizaines', exemple: '30 + 40', types: ['perles', 'eclair'], strategie: 'dizaines', tirer: function () {
      if (pile()) { var a = entre(1, 8); return calcul(a * 10, entre(1, 9 - a) * 10); }
      var n = entre(11, 89); return pile() ? calcul(n, 10) : calcul(10, n); } },
    { id: 'A13', titre: 'Deux chiffres + un', exemple: '34 + 5', types: ['eclair'], strategie: 'decomposer', tirer: function () {
      return calcul(entre(1, 8) * 10 + entre(1, 9), entre(1, 9)); } },
    { id: 'A14', titre: 'Sans retenue', exemple: '34 + 25', types: ['eclair'], strategie: 'decomposer', couleurs: true, tirer: function () {
      var ua = entre(0, 8), ub = entre(1, 9 - ua), da = entre(1, 7), db = entre(1, 8 - da); return calcul(da * 10 + ua, db * 10 + ub); } },
    { id: 'A15', titre: 'Avec retenue, de tête', exemple: '38 + 27', types: ['pasAPas', 'eclair'], strategie: 'decomposer', tirer: function () {
      var ua = entre(1, 9), ub = entre(10 - ua, 9), da = entre(1, 7), db = entre(1, 8 - da); return calcul(da * 10 + ua, db * 10 + ub); } },
    { id: 'A16', titre: 'L\'addition posée', exemple: '347 + 285', types: ['colonnes'], strategie: 'colonnes', tirer: function () {
      // retenue aux unités ET aux dizaines, somme sous 1 000 : les cinq cases ont toujours une réponse
      for (;;) { var a = entre(101, 899), b = entre(101, 899), u = a % 10 + b % 10, d = dizaine(a) + dizaine(b) + ent(u / 10);
        if (u >= 10 && d >= 10 && a + b < 1000) return calcul(a, b); } } }
  ];
  function ent(x) { return Math.floor(x); }
  function dizaine(n) { return ent(n / 10) % 10; }
  function rang(id) { for (var i = 0; i < PALIERS.length; i++) if (PALIERS[i].id === id) return i; return 0; }
  function palierDe(profil) { return PALIERS[rang(profil.palier)]; }
  function premierPalierDe(c) {
    for (var i = 0; i < PALIERS.length; i++) if (PALIERS[i].faits && PALIERS[i].faits.some(function (f) { return memes(f, c); })) return PALIERS[i];
    return null;
  }

  /* ---------- une question ---------- */
  function accord(n, nom) { return n + ' ' + nom + (n < 2 ? '' : 's'); }

  /** Les types sous lesquels un calcul se pose dans son palier (hors « trois réponses », décidé par le profil). */
  function typesPossibles(c, p) {
    var pas = p.strategie === 'presqueDoubles' ? Math.abs(c.a - c.b) === 1
      : p.strategie === 'ajouterNeuf' ? c.a === 9 || c.b === 9
      : p.strategie === 'passerLaDizaine' ? c.a + c.b > 10 && c.a < 10 && c.b < 10 : true;
    var t = p.types.filter(function (x) { return !(x === 'cache' && !dansLaTable(c)) && !(x === 'pasAPas' && !pas); });
    return t.length ? t : ['eclair'];
  }

  /** Le découpage du pas à pas, selon la stratégie du palier. */
  function etapes(c, strategie) {
    var a = c.a, b = c.b, s = a + b;
    if (strategie === 'presqueDoubles') { var m = Math.min(a, b); return [{ gauche: m + ' + ' + m, attendu: 2 * m }, { gauche: 2 * m + ' + 1', attendu: s }]; }
    if (strategie === 'ajouterNeuf') { var o = a === 9 ? b : a; return [{ gauche: '10 + ' + o, attendu: 10 + o }, { gauche: 10 + o + ' − 1', attendu: s }]; }
    if (strategie === 'decomposer') { var d = ent(b / 10) * 10, x = a + d; return [{ gauche: a + ' + ' + d, attendu: x }, { gauche: x + ' + ' + b % 10, attendu: s }]; }
    var g = Math.max(a, b), p = Math.min(a, b), cpl = 10 - g;
    return [{ gauche: g + ' + ' + cpl, attendu: 10 }, { gauche: '10 + ' + (p - cpl), attendu: s }];
  }

  function exercice(type, c, palier, estRevision) {
    var a = c.a, b = c.b, s = a + b, saisies;
    if (type === 'cache') saisies = [{ gauche: a + ' + ?', attendu: b }];
    else if (type === 'pasAPas') saisies = etapes(c, palier.strategie);
    else if (type === 'colonnes') {
      var u = a % 10 + b % 10, d = dizaine(a) + dizaine(b) + ent(u / 10);
      // ordre de saisie : unités, retenue des dizaines, dizaines, retenue des centaines, centaines
      saisies = [{ gauche: 'u', attendu: s % 10 }, { gauche: 'rd', attendu: ent(u / 10) }, { gauche: 'd', attendu: dizaine(s) }, { gauche: 'rc', attendu: ent(d / 10) }, { gauche: 'c', attendu: ent(s / 100) }];
    } else saisies = [{ gauche: a + ' + ' + b, attendu: s }];
    var choix = [];
    if (type === 'trois') {
      var autres = melanger([-1, 1, 2, -2].map(function (e) { return s + e; }).filter(function (n) { return n >= 0; }));
      choix = melanger([s].concat(autres.slice(0, 2)));
    }
    return { type: type, calcul: c, palier: palier.id, strategie: palier.strategie, couleurs: !!palier.couleurs, saisies: saisies, choix: choix, estRetour: false, estRevision: !!estRevision };
  }

  function texteDit(e, etape) {
    var a = e.calcul.a, b = e.calcul.b;
    if (e.type === 'cache') return a + ' + ? = ' + (a + b) + '. Quel nombre manque ?';
    if (e.type === 'colonnes') return a + ' + ' + b + '. Commence par les unités.';
    if (e.type === 'pasAPas') return e.saisies[Math.min(etape || 0, e.saisies.length - 1)].gauche + ' = ?';
    return a + ' + ' + b + ' = ?';
  }
  /** La consigne d'une addition posée suit la case où l'enfant écrit. */
  function consigneColonnes(etape) {
    return ['Commence par les unités.', 'La retenue, chez les dizaines (0 s\'il n\'y en a pas).', 'Maintenant les dizaines.',
      'La retenue, chez les centaines (0 s\'il n\'y en a pas).', 'Et pour finir, les centaines.'][etape];
  }
  function reponseTexte(e) {
    if (e.type === 'cache') return String(e.calcul.b);
    if (e.type === 'colonnes') return e.calcul.a + ' + ' + e.calcul.b + ' = ' + (e.calcul.a + e.calcul.b);
    return String(e.calcul.a + e.calcul.b);
  }
  /** La façon de trouver, en une ligne. */
  function strategieTexte(e) {
    var a = e.calcul.a, b = e.calcul.b;
    if (e.type === 'colonnes') { var ua = a % 10, ub = b % 10;
      return ua + ub >= 10 ? ua + ' + ' + ub + ' = ' + (ua + ub) + ' : j\'écris ' + (ua + ub) % 10 + ', je retiens 1 chez les dizaines.' : 'On additionne colonne par colonne.'; }
    if (e.type === 'pasAPas') return e.saisies.map(function (s) { return s.gauche + ' = ' + s.attendu; }).join(', puis ');
    var s = a + b, g = Math.max(a, b), p = Math.min(a, b), st = e.strategie;
    if (a === b && a > 10) { // 30 + 30 ou 24 + 24 : un grand double, dizaines puis unités
      var du = ent(a / 10) * 10, un = a % 10, fin = 'donc ' + a + ' + ' + a + ' = ' + s + '.';
      return un === 0 ? a / 10 + ' + ' + a / 10 + ' = ' + a / 5 + ', ' + fin : du + ' + ' + du + ' = ' + 2 * du + ', ' + un + ' + ' + un + ' = ' + 2 * un + ', ' + fin;
    }
    if (st === 'presqueDoubles' && g - p === 1) return p + ' + ' + p + ' = ' + 2 * p + ', puis ' + 2 * p + ' + 1 = ' + s + '.';
    if (st === 'ajouterNeuf' && (a === 9 || b === 9) && s > 10) { var o = a === 9 ? b : a; return '10 + ' + o + ' = ' + (10 + o) + ', puis ' + (10 + o) + ' − 1 = ' + s + '.'; }
    if (st === 'decomposer') {
      if (b >= 10) { var d = ent(b / 10) * 10, x = a + d; return a + ' + ' + d + ' = ' + x + ', puis ' + x + ' + ' + b % 10 + ' = ' + s + '.'; }
      return a % 10 + ' + ' + b + ' = ' + (a % 10 + b) + ', donc ' + a + ' + ' + b + ' = ' + s + '.';
    }
    if (st === 'dizaines') {
      if (a % 10 === 0 && b % 10 === 0) return accord(a / 10, 'dizaine') + ' + ' + accord(b / 10, 'dizaine') + ' = ' + accord(s / 10, 'dizaine') + '.';
      return g + ' + 10 : une dizaine de plus, ' + s + '.';
    }
    if (s === 10 && a !== b) return a + ' et ' + b + ' sont des amis de 10.';
    if (a === b) return a + ' + ' + a + ', c\'est le double de ' + a + '.';
    if (p === 0) return g + ' + 0 = ' + g + ' : on n\'ajoute rien.';
    if (p === 1) return 'Après ' + g + ', il y a ' + s + '.';
    if (p === 2 && s <= 10) return 'Après ' + g + ', il y a ' + (g + 1) + ', puis ' + s + '.';
    if (g === 10 && p < 10) return '10 + ' + p + ' = ' + s + ' : une dizaine et ' + accord(p, 'unité') + '.';
    if (a < 10 && b < 10 && s > 10) return g + ' + ' + (10 - g) + ' = 10, puis 10 + ' + (p - 10 + g) + ' = ' + s + '.';
    return a + ' + ' + b + ' = ' + s + '.';
  }
  function estJuste(e, donnees) {
    return donnees.length === e.saisies.length && e.saisies.every(function (s, i) { return s.attendu === donnees[i]; });
  }

  /* ---------- un enfant ---------- */
  function nouveauProfil(o) {
    return { id: o.id, nom: o.nom, animal: o.animal, fond: o.fond || 0, seuil: o.seuil || 5, duree: o.duree || 15, palier: o.palier || 'A1',
      trois: !!o.trois, faits: {}, astuces: [], seances: [], secondes: {}, finiLe: null, reveilleLe: null, dernier: null, reponses: [] };
  }
  function etat(profil, c) { return profil.faits[cle(c)] || { statut: 'pasVu', jours: [], prochaine: null, rang: 0 }; }
  function dort(profil, jour) { return profil.finiLe === jour && profil.reveilleLe !== jour; }
  function minutes(profil, jour) { return ent((profil.secondes[jour] || 0) / 60); }
  function nombreSus(profil) {
    return Object.keys(profil.faits).filter(function (k) { return profil.faits[k].statut === 'su' && dansLaTable(depuisCle(k)); }).length;
  }
  /** Les jours de suite : le week-end ne casse rien, un jour de semaine manqué par semaine est pardonné. */
  function serie(profil, aujourdhui) {
    var joues = Object.keys(profil.secondes).filter(function (j) { return profil.secondes[j] > 0; }).map(Number);
    if (!joues.length) return 0;
    var a = {}, gels = {}, compte = 0, premier = Math.min.apply(null, joues);
    joues.forEach(function (j) { a[j] = true; });
    for (var j = a[aujourdhui] ? aujourdhui : aujourdhui - 1; j >= premier; j--) {
      var s = jourDeSemaine(j);
      if (a[j]) compte++;
      else if (s === 1 || s === 7) { /* week-end */ }
      else if (!gels[semaineDe(j)]) gels[semaineDe(j)] = true;
      else break;
    }
    return compte;
  }

  /* ---------- une séance : 15 calculs, 18 au plus avec ceux qui reviennent ---------- */
  var TAILLE = 15, MAXIMUM = 18, REVISIONS = 6, INTERVALLES = [1, 3, 7, 14, 30], JOURNAL = 3000;

  function composer(profil, rangPalier, jour) {
    var palier = PALIERS[rangPalier];
    // 1. révisions : fragiles d'abord, puis sus arrivés à échéance, les plus anciens en premier
    var revs = Object.keys(profil.faits).filter(function (k) { var e = profil.faits[k];
      return (e.statut === 'su' || e.statut === 'fragile') && e.prochaine !== null && e.prochaine <= jour;
    }).sort(function (x, y) { var ex = profil.faits[x], ey = profil.faits[y];
      if ((ex.statut === 'fragile') !== (ey.statut === 'fragile')) return ex.statut === 'fragile' ? -1 : 1;
      return ex.prochaine - ey.prochaine || (x < y ? -1 : 1);
    }).slice(0, REVISIONS).map(depuisCle);
    // 2. le palier : d'abord ce qui n'est pas su, chaque calcul une fois avant de recommencer
    var pal = [], n = TAILLE - revs.length;
    if (palier.faits) {
      var su = function (c) { return etat(profil, c).statut === 'su'; };
      var ordre = melanger(palier.faits.filter(function (c) { return !su(c); })).concat(melanger(palier.faits.filter(su)));
      for (var k = 0; pal.length < n; k++) pal.push(ordre[k % ordre.length]);
    } else while (pal.length < n) pal.push(palier.tirer());
    // 3. le type de chaque question
    var type = function (c, p, i) {
      if (profil.trois && palierDe(profil).trois && dansLaTable(c)) return 'trois';
      var t = typesPossibles(c, p); return t[(i + entre(0, t.length - 1)) % t.length];
    };
    var q = pal.map(function (c, i) { return exercice(type(c, palier, i), c, palier); });
    revs.forEach(function (c, i) {
      // la révision repose le calcul avec le palier où il a été joué
      var id = etat(profil, c).palier, p = id ? PALIERS[rang(id)] : premierPalierDe(c) || palier, t = type(c, p, i);
      q.push(exercice(t === 'pasAPas' || t === 'colonnes' ? 'eclair' : t, c, p, true));
    });
    return ordonner(melanger(q), profil.dernier);
  }

  /** Jamais deux fois le même calcul d'affilée, et pas plus de trois fois le même type quand on peut l'éviter. */
  function ordonner(q, precedent) {
    var reste = q.slice(), sortie = [];
    while (reste.length) {
      var dernier = sortie.length ? sortie[sortie.length - 1].calcul : precedent, fin = sortie.slice(-3);
      var typeSerie = fin.length === 3 && fin[0].type === fin[1].type && fin[1].type === fin[2].type ? fin[2].type : null;
      var i = indice(reste, function (e) { return !memes(e.calcul, dernier) && e.type !== typeSerie; });
      if (i < 0) i = indice(reste, function (e) { return !memes(e.calcul, dernier); });
      sortie.push(reste.splice(Math.max(0, i), 1)[0]);
    }
    // dernier recours : un doublon resté collé s'échange avec une question plus loin
    for (var n = 1; n < sortie.length; n++) {
      if (!memes(sortie[n].calcul, sortie[n - 1].calcul)) continue;
      for (var j = 0; j < sortie.length; j++) {
        if (j === n || j === n - 1 || memes(sortie[j].calcul, sortie[n - 1].calcul)) continue;
        if (j + 1 < sortie.length && memes(sortie[j + 1].calcul, sortie[n].calcul)) continue;
        if (memes(j === 0 ? precedent : sortie[j - 1].calcul, sortie[n].calcul)) continue;
        if (n + 1 < sortie.length && memes(sortie[n + 1].calcul, sortie[j].calcul)) continue;
        var x = sortie[n]; sortie[n] = sortie[j]; sortie[j] = x; break;
      }
    }
    return sortie;
  }
  function indice(l, f) { for (var i = 0; i < l.length; i++) if (f(l[i])) return i; return -1; }

  function Seance(profil, jour, rangPalier, listeImposee) {
    this.rang = rangPalier === undefined || rangPalier === null ? rang(profil.palier) : rangPalier;
    this.jour = jour;
    this.liste = listeImposee || composer(profil, this.rang, jour);
    this.index = 0; this.premiers = []; this.erreurs = {}; this.revenus = {}; this.nouveauxSus = {};
  }
  Seance.prototype.courant = function () { return this.liste[this.index] || null; };

  /** Enregistre la réponse à la question courante. `donnees` : un nombre par case ; au pas à pas, s'arrête à l'étape fausse. */
  Seance.prototype.repondre = function (profil, donnees, temps) {
    var ex = this.courant(), jour = this.jour, k = cle(ex.calcul), juste = estJuste(ex, donnees), rapide = juste && temps < profil.seuil;
    var mesure = ex.type !== 'pasAPas' && ex.type !== 'colonnes', e = profil.faits[k] || (profil.faits[k] = etat(profil, ex.calcul)), devientSu = false;
    profil.reponses.push({ c: k, t: ex.type, s: donnees.join(','), j: juste, d: Math.round(temps * 10) / 10, r: ex.estRetour });
    if (profil.reponses.length > JOURNAL) profil.reponses.splice(0, profil.reponses.length - JOURNAL);
    if (!ex.estRetour) this.premiers.push({ juste: juste, rapide: rapide && ex.type !== 'colonnes' });
    e.temps = Math.round(temps * 10) / 10; e.palier = ex.palier;
    if (!ex.estRetour) e.trouve = juste;
    if (juste) {
      if (e.statut === 'su') {
        if (e.prochaine !== null && e.prochaine <= jour && !ex.estRetour) {
          if (rapide) { e.rang = Math.min(e.rang + 1, INTERVALLES.length - 1); e.prochaine = jour + INTERVALLES[e.rang]; }
          else e.prochaine = jour + 1; // juste mais lent : on le revoit demain sans avancer
        }
      } else {
        e.statut = 'enCours';
        if (rapide && mesure && !ex.estRetour && e.jours.indexOf(jour) < 0) e.jours.push(jour);
        if (e.jours.length >= 2) { e.statut = 'su'; e.rang = 0; e.prochaine = jour + INTERVALLES[0]; devientSu = true; this.nouveauxSus[k] = true; }
      }
    } else {
      this.erreurs[k] = (this.erreurs[k] || 0) + 1;
      e.jours = [];
      if (e.statut === 'su' || this.erreurs[k] >= 2) { e.statut = 'fragile'; e.prochaine = jour + 1; e.rang = 0; }
      else if (e.statut === 'pasVu') e.statut = 'enCours';
      delete this.nouveauxSus[k];
      if (!ex.estRetour && !this.revenus[k] && this.erreurs[k] === 1) this.faireRevenir(ex);
    }
    return { juste: juste, devientSu: devientSu, reponse: reponseTexte(ex), strategie: strategieTexte(ex) };
  };

  /** Le calcul raté revient deux ou trois questions plus tard, une seule fois. */
  Seance.prototype.faireRevenir = function (ex) {
    var l = this.liste, i = this.index;
    this.revenus[cle(ex.calcul)] = true;
    if (l.slice(i + 1, i + 4).some(function (x) { return memes(x.calcul, ex.calcul); })) return;
    for (var pos = i + 3; pos >= i + 2; pos--) {
      if (pos > l.length || pos >= MAXIMUM || memes(l[pos - 1].calcul, ex.calcul) || (l[pos] && memes(l[pos].calcul, ex.calcul))) continue;
      var copie = {}; Object.keys(ex).forEach(function (c) { copie[c] = ex[c]; });
      copie.estRetour = true; l.splice(pos, 0, copie); break;
    }
    if (l.length > MAXIMUM) l.length = MAXIMUM;
  };

  /** Clôt la séance : étoiles, minutes du jour, palier validé ou non. */
  Seance.prototype.terminer = function (profil, secondes) {
    var jour = this.jour, p = this.premiers, s = Math.max(1, Math.round(secondes)), palier = PALIERS[this.rang];
    var justes = p.filter(function (x) { return x.juste; }).length, rapides = p.filter(function (x) { return x.rapide; }).length;
    var taux = p.length ? justes / p.length : 0, etoiles = taux >= 0.9 && rapides * 2 >= justes ? 3 : taux >= 0.75 ? 2 : 1;
    profil.secondes[jour] = (profil.secondes[jour] || 0) + s;
    profil.seances.push({ jour: jour, palier: palier.id, justes: justes, total: p.length, secondes: s, etoiles: etoiles });
    if (this.liste.length) profil.dernier = this.liste[this.liste.length - 1].calcul;
    var valide = false, nouveau = null;
    if (palier.id === profil.palier && palierValide(profil, palier)) {
      valide = true;
      if (this.rang + 1 < PALIERS.length) { nouveau = PALIERS[this.rang + 1]; profil.palier = nouveau.id; }
    }
    var finie = false;
    if (profil.reveilleLe !== jour && profil.secondes[jour] >= profil.duree * 60) { profil.finiLe = jour; finie = true; }
    return { justes: justes, total: p.length, secondes: s, nouveauxSus: Object.keys(this.nouveauxSus).length, etoiles: etoiles,
      serie: serie(profil, jour), journeeFinie: finie, valide: valide, nouveauPalier: nouveau };
  };

  /** 90 % de justes sur deux jours différents, et chaque calcul du palier su, ou trouvé du premier coup la dernière fois. */
  function palierValide(profil, palier) {
    var jours = {};
    profil.seances.forEach(function (s) { if (s.palier === palier.id && s.total && s.justes / s.total >= 0.9) jours[s.jour] = true; });
    if (Object.keys(jours).length < 2) return false;
    return !palier.faits || palier.faits.every(function (c) { var e = etat(profil, c); return e.statut === 'su' || (e.statut !== 'fragile' && e.trouve === true); });
  }

  /* ---------- ce que lit l'espace parent ---------- */
  function tempsMoyen(profil) {
    var t = profil.reponses.filter(function (r) { return r.j && !r.r && r.t !== 'pasAPas' && r.t !== 'colonnes'; });
    return t.length ? t.reduce(function (s, r) { return s + r.d; }, 0) / t.length : null;
  }
  function plusFrequente(l) {
    var n = {}, m = null;
    l.forEach(function (r) { n[r.s] = (n[r.s] || 0) + 1; });
    Object.keys(n).forEach(function (s) { if (m === null || n[s] > n[m]) m = s; });
    return m;
  }
  /** « 7 + 8 donne souvent 14 » : les trois calculs les plus ratés, au moins deux fois. */
  function erreursQuiReviennent(profil) {
    var par = {};
    profil.reponses.forEach(function (r) { if (!r.j && r.t !== 'pasAPas' && r.t !== 'colonnes') (par[r.c] = par[r.c] || []).push(r); });
    return Object.keys(par).filter(function (k) { return par[k].length >= 2; })
      .sort(function (x, y) { return par[y].length - par[x].length || (x < y ? -1 : 1); }).slice(0, 3)
      .map(function (k) { return { calcul: k.replace('+', ' + '), reponse: plusFrequente(par[k]) }; });
  }
  function detail(profil, c) {
    var e = etat(profil, c), t = c.a + ' + ' + c.b + ' = ' + (c.a + c.b) + ' · ' + { su: 'su', enCours: 'en cours', fragile: 'fragile, à revoir', pasVu: 'pas encore vu' }[e.statut];
    var f = plusFrequente(profil.reponses.filter(function (r) { return r.c === cle(c) && !r.j && r.t !== 'pasAPas'; }));
    if (f !== null) t += ' · souvent répondu ' + f;
    if (e.temps) t += ' · dernière réponse en ' + String(e.temps).replace('.', ',') + ' s';
    return t;
  }

  /* ---------- les astuces : trois écrans où l'enfant fait chaque étape, puis un récapitulatif ----------
     egalite : « ? » est la case à remplir. visuel : cadre de 10, dernières perles marquées, barrette, groupe à part. */
  var ASTUCES = {
    amis10: { titre: 'Les amis de 10', etapes: [
      { consigne: 'Il y a 7 perles. Combien de cases vides pour aller à 10 ?', visuel: { cadre: 7 }, egalite: '7 + ? = 10', attendu: 3 },
      { consigne: 'Et avec 6 perles, combien pour aller à 10 ?', visuel: { cadre: 6 }, egalite: '6 + ? = 10', attendu: 4 },
      { consigne: '6 et 4, ça fait combien ?', visuel: { cadre: 10, ajout: 4 }, egalite: '6 + 4 = ?', attendu: 10 }],
      recap: ['7 + ', '3', ' = 10'], phrase: 'Deux amis de 10 remplissent la barrette de 10.' },
    presqueDoubles: { titre: 'Presque des doubles', etapes: [
      { consigne: 'Pour faire 6 + 7, je pense au double. 6 + 6, ça fait ?', visuel: { cadre: 6, groupe: 6 }, egalite: '6 + 6 = ?', attendu: 12 },
      { consigne: '7, c\'est 6 et encore 1. 12 + 1, ça fait ?', visuel: { cadre: 6, groupe: 7 }, egalite: '12 + 1 = ?', attendu: 13 },
      { consigne: 'Alors 6 + 7, ça fait ?', visuel: { cadre: 6, groupe: 7 }, egalite: '6 + 7 = ?', attendu: 13 }],
      recap: ['6 + 7 = 6 + 6 + ', '1', ' = 13'], phrase: 'Je fais le double, puis j\'ajoute 1.' },
    ajouter9: { titre: 'Ajouter 9', etapes: [
      { consigne: '9, c\'est presque 10. Pour faire 9 + 5, je fais d\'abord 10 + 5.', visuel: { barrette: true, groupe: 5 }, egalite: '10 + 5 = ?', attendu: 15 },
      { consigne: 'J\'ai mis 1 de trop. 15 moins 1, ça fait ?', visuel: { cadre: 9, groupe: 5 }, egalite: '15 − 1 = ?', attendu: 14 },
      { consigne: 'Alors 9 + 5, ça fait ?', visuel: { cadre: 9, groupe: 5 }, egalite: '9 + 5 = ?', attendu: 14 }],
      recap: ['9 + 5 = 10 + 5 − ', '1', ' = 14'], phrase: 'J\'ajoute 10, puis j\'enlève 1.' },
    dizaine: { titre: 'Passer la dizaine', etapes: [
      { consigne: 'Pour faire 8 + 5, je complète à 10. Combien pour aller à 10 ?', visuel: { cadre: 8, groupe: 5 }, egalite: '8 + ? = 10', attendu: 2 },
      { consigne: '5, c\'est 2 et encore combien ?', visuel: { cadre: 10, ajout: 2, groupe: 3 }, egalite: '5 = 2 + ?', attendu: 3 },
      { consigne: '10 et encore 3, ça fait ?', visuel: { barrette: true, groupe: 3 }, egalite: '10 + 3 = ?', attendu: 13 }],
      recap: ['8 + 5 = 8 + ', '2', ' + 3 = 13'], phrase: 'Je complète à 10, puis j\'ajoute le reste.' }
  };

  /* ---------- tout ce que la voix peut dire ---------- */
  var DIT = {
    quiJoue: 'Qui joue ?', bravo: 'Bravo !', regarde: 'Regarde bien les perles.',
    bonjour: function (nom) { return 'Bonjour' + (nom ? ' ' + nom : '') + ' !'; },
    aDemain: function (nom) { return 'À demain' + (nom ? ', ' + nom : '') + ' !'; },
    finDeJournee: function (nom) { return 'Fini pour aujourd\'hui ! À demain' + (nom ? ', ' + nom : '') + '.'; },
    seanceFinie: function (j, t) { return 'Séance finie ! ' + accord(j, 'juste') + ' sur ' + t + '.'; },
    reponse: function (r) { return 'La réponse, c\'est ' + r.reponse + '. ' + r.strategie; },
    recap: function (a) { return a.recap.join('') + '. ' + a.phrase; }
  };

  return { PALIERS: PALIERS, ASTUCES: ASTUCES, DIT: DIT, Seance: Seance, TAILLE: TAILLE, MAXIMUM: MAXIMUM,
    calcul: calcul, cle: cle, jourDe: jourDe, jourDeSemaine: jourDeSemaine, rang: rang, palierDe: palierDe, dansLaTable: dansLaTable, typesPossibles: typesPossibles,
    exercice: exercice, texteDit: texteDit, reponseTexte: reponseTexte, strategieTexte: strategieTexte, consigneColonnes: consigneColonnes, accord: accord,
    nouveauProfil: nouveauProfil, etat: etat, dort: dort, minutes: minutes, nombreSus: nombreSus, serie: serie,
    tempsMoyen: tempsMoyen, erreursQuiReviennent: erreursQuiReviennent, detail: detail,
    hasard: function (f) { alea = f; } };
});
