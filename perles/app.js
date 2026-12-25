/* Les Perles, version web : les écrans. Pensée pour un petit téléphone Android tenu en hauteur.
   Tout reste sur le téléphone (localStorage) : aucun compte, aucune mesure, rien n'est envoyé.
   Paramètres réservés aux tests : ?essai (réponse attendue lisible dans window.PERLES), ?muet. */
(function () {
  'use strict';
  var M = Moteur, D = Moteur.DIT, V = Voix, CLE = 'perles.famille';
  var ESSAI = /[?&]essai/.test(location.search);
  if (/[?&]muet/.test(location.search)) V.muet(true);
  var app = document.getElementById('app');
  var FONDS = [['#FFEFC4', '#F1D58A'], ['#DCEFF8', '#B5DCEC'], ['#FFE1E8', '#F2BBC9'], ['#E2F3DC', '#BFDDB3']];
  // ce que le parent choisit en ajoutant un enfant ; chaque réglage se reprend ensuite un par un
  var NIVEAUX = [
    { palier: 'A1', titre: 'Il débute', texte: 'On commence par 4 + 1, avec des perles à regarder et trois réponses à toucher.', trois: true, seuil: 6, duree: 10 },
    { palier: 'A4', titre: 'Il ajoute 1 ou 2 sans peine', texte: 'On continue avec 7 + 3 et toutes les additions jusqu\'à 10.', seuil: 5, duree: 10 },
    { palier: 'A8', titre: 'Il sait ses additions jusqu\'à 10', texte: 'On passe à 6 + 7, 9 + 5, 8 + 5.', seuil: 4, duree: 15 },
    { palier: 'A12', titre: 'Il connaît toute sa table', texte: 'On ajoute les grands nombres, 38 + 27, puis l\'addition posée.', seuil: 5, duree: 15 }
  ];

  /* ---------- ce que le téléphone garde ---------- */
  var famille = lire(), S = { ecran: 'qui', id: null };
  function lire() {
    var brut = null;
    try { brut = localStorage.getItem(CLE); if (brut) { var f = JSON.parse(brut); if (f && f.version === 1 && f.profils) return f; } } catch (e) { /* illisible : mis de côté ci-dessous */ }
    if (brut) try { localStorage.setItem(CLE + '.illisible-' + Date.now(), brut); } catch (e) { /* plus de place */ }
    return { version: 1, profils: [], sons: true };
  }
  function garder() {
    try { localStorage.setItem(CLE, JSON.stringify(famille)); S.plein = false; } catch (e) { S.plein = true; }
  }
  function profil(id) { return famille.profils.filter(function (p) { return p.id === (id || S.id); })[0]; }
  function aujourdhui() { return M.jourDe(new Date()); }

  /* ---------- petits outils ---------- */
  function html(t) { return String(t).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function fois(n, f) { var s = ''; for (var i = 0; i < n; i++) s += f(i); return s; }
  function de(nom) { return (/^[aeiouyhàâéèêëîïôûü]/i.test(nom) ? 'd\'' : 'de ') + html(nom); }
  function avatar(p, cl) { var f = FONDS[p.fond % FONDS.length]; return '<span class="' + cl + '" style="background:' + f[0] + ';box-shadow:0 .5rem 0 ' + f[1] + '">' + SVG[p.animal]() + '</span>'; }
  function bouton(texte, action, cl, plus) { return '<button class="b ' + (cl || '') + '" data-a="' + action + '" ' + (plus || '') + '>' + texte + '</button>'; }
  function icone(nom, action, label, cl) { return '<button class="icone ' + (cl || '') + '" data-a="' + action + '" aria-label="' + label + '">' + SVG[nom]() + '</button>'; }
  function duree(s) { return s < 60 ? s + ' s' : Math.floor(s / 60) + ' min ' + ('0' + s % 60).slice(-2); }
  function dirNom(f, p, apres) { V.dire(f(p.nom), f(), apres); }

  /* ---------- le rendu ---------- */
  function aller(ecran) { S.ecran = ecran; S.message = null; rendre(true); }
  function rendre(neuf) {
    var bas = neuf ? 0 : (app.querySelector('.defile') || {}).scrollTop || 0;
    app.innerHTML = ECRANS[S.ecran]() + (S.message ? '<div class="toast">' + S.message + '</div>' : '');
    var e = app.firstElementChild; if (neuf) e.className += ' entre';
    var d = app.querySelector('.defile'); if (d && bas) d.scrollTop = bas;
    if (S.ecran === 'chemin' && neuf) { var j = app.querySelector('.pp.jour'), v = app.querySelector('.voie'); if (j) v.scrollTop = j.getBoundingClientRect().top - v.getBoundingClientRect().top - v.clientHeight / 2 + 40; }
    if (S.message) { clearTimeout(S.minuteur); S.minuteur = setTimeout(function () { S.message = null; var t = app.querySelector('.toast'); if (t) t.remove(); }, 2800); }
    if (ESSAI) window.PERLES = { etat: S, famille: famille, attendu: S.ecran === 'exo' ? S.seance.courant() : null, manques: V.manques };
  }
  function message(t) { S.message = t; rendre(); }

  var ECRANS = {
    /* 1 · Qui joue ? */
    qui: function () {
      if (!famille.profils.length) return '<section class="ecran bienvenue"><div class="defile">' + SVG.perle('joie') +
        '<h1>Bienvenue dans Les Perles</h1><p>Une appli pour apprendre ses additions, dix minutes par jour, avec une voix qui lit tout.</p>' +
        '<p>Tout reste sur ce téléphone : pas de compte, pas de publicité.</p></div><div class="pied">' + bouton('Ajouter un enfant', 'ajouter', 'large') + '</div></section>';
      var j = aujourdhui(), n = famille.profils.length;
      return '<section class="ecran qui"><div class="haut"><span class="vide"></span>' + icone('cadenas', 'cadenas', 'Espace parent') + '</div><div class="defile centre">' +
        '<div class="qui-tete">' + SVG.perle() + '<h1>Qui joue ?</h1></div><div class="profils' + (n > 2 ? ' petits' : '') + '">' + famille.profils.map(function (p) { var d = M.dort(p, j);
          return '<button class="profil' + (d ? ' dort' : '') + '" data-a="profil" data-p="' + p.id + '">' + avatar(p, 'rond') + '<span class="nom">' + html(p.nom) + '</span><span class="etat">' + (d ? 'À demain !' : '') + '</span></button>'; }).join('') +
        '</div></div></section>';
    },

    /* 2 · Le chemin */
    chemin: function () {
      var p = profil(), ici = M.rang(p.palier), mini = '';
      for (var a = 0; a <= 10; a++) for (var b = 0; b <= 10; b++) mini += '<i' + (M.etat(p, M.calcul(a, b)).statut === 'su' ? ' class="su"' : '') + '></i>';
      var voie = M.PALIERS.map(function (pal, i) {
        var e = p.seances.filter(function (s) { return s.palier === pal.id; }).map(function (s) { return s.etoiles; }), pas = [];
        if (i < ici) { e = e.slice(-4); pas = [0, 1, 2, 3].map(function (n) { return { fait: true, etoiles: e[n] }; }); }
        else if (i === ici) { e = e.slice(-3); pas = e.map(function (x) { return { fait: true, etoiles: x }; }).concat({ jour: true }, [{}, {}, {}].slice(e.length)); }
        else pas = [{}, {}, {}, {}];
        return '<div class="palier' + (i > ici ? ' verrou' : '') + '"><div class="palier-titre"><h2>' + pal.titre + '</h2><span>' + pal.exemple + '</span></div>' + pas.map(function (x, n) {
          var x0 = 'style="left:' + [0, 5, 0, -5][n % 4] + 'rem"';
          if (x.fait) return '<button class="pp fait" data-a="rejouer" data-i="' + i + '" ' + x0 + ' aria-label="' + pal.titre + ', rejouer">' + SVG.coche() + (x.etoiles ? '<span class="etoiles">' + fois(3, function (k) { return SVG.etoile(k < x.etoiles); }) + '</span>' : '') + '</button>';
          if (x.jour) return '<button class="pp jour" data-a="jour" ' + x0 + ' aria-label="Séance du jour"><span class="bulle">C\'est ici !</span><svg viewBox="0 0 24 24"><path d="M12 2.5l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.3l-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9z" fill="#FDFCFF"/></svg></button>';
          return '<span class="pp avenir" ' + x0 + '>' + SVG.etoile(false) + '</span>'; }).join('') + '</div>'; }).join('');
      return '<section class="ecran chemin"><div class="bord"><div class="bord-l"><div class="qui-est">' + avatar(p, 'av') + '<b>' + html(p.nom) + '</b></div><div class="sus"><b>' + M.nombreSus(p) + '</b> / 121<span>calculs que tu sais</span></div></div>' +
        '<div class="bord-r"><button class="lien" data-a="qui">Changer</button><div class="mini">' + mini + '</div></div></div><div class="voie defile">' + voie + '</div></section>';
    },

    /* 3 et 4 · L'exercice, puis le bandeau */
    exo: function () {
      var e = S.seance.courant(), trois = e.type === 'trois';
      return '<section class="ecran exo"><div class="haut">' + icone('croix', 'fermer', 'Fermer') + '<div class="barre"><i style="width:' + Math.round(100 * S.seance.index / S.seance.liste.length) + '%"></i></div>' + icone('hp', 'redire', 'Réécouter', 'son') + '</div>' +
        '<div class="scene">' + scene(e) + '</div>' + (trois ? '' : pave()) + '<div class="pied">' + bouton('Vérifier', 'verifier', 'large', pret(e) ? '' : 'disabled') + '</div>' + bandeau() + '</section>';
    },

    /* 5 · La découverte d'une astuce */
    decouverte: function () {
      var a = M.ASTUCES[S.astuce.id], n = S.astuce.etape, fin = n >= a.etapes.length, x = a.etapes[n], corps;
      if (fin) corps = SVG.perle('joie saute') + '<div class="recap">' + a.recap[0] + '<b>' + a.recap[1] + '</b>' + a.recap[2] + '</div><p class="consigne">' + a.phrase + '</p>';
      else { var v = x.visuel, g = v.barrette ? barrette() : v.cadre ? cadre(v.cadre, v.ajout) : '';
        corps = '<p class="consigne">' + x.consigne + '</p><div class="perles' + (v.barrette ? ' pile' : '') + '">' + g + (v.groupe ? '<span class="et">+</span>' + groupe(v.groupe) : '') + '</div>' +
          ligne(x.egalite.split(' ').map(function (m) { return m === '?' ? kase(S.astuce.v, S.astuce.etat || 'active') : morceau(m); }), 'moyen'); }
      return '<section class="ecran exo decouverte"><div class="haut">' + icone('croix', 'fermer', 'Fermer') + '<span class="titre-haut">Astuce : ' + a.titre.toLowerCase() + '</span>' + icone('hp', 'redire', 'Réécouter', 'son') + '</div>' +
        '<div class="points">' + fois(a.etapes.length + 1, function (i) { return '<i' + (i <= n ? ' class="on"' : '') + '></i>'; }) + '</div><div class="scene">' + corps + '</div>' + (fin ? '' : pave()) +
        '<div class="pied">' + (fin ? bouton('À moi !', 'amoi', 'large') : bouton('Vérifier', 'verifier-astuce', 'large', S.astuce.v ? '' : 'disabled')) + '</div></section>';
    },

    /* 6 · Fin de séance */
    fin: function () {
      var b = S.bilan, p = profil();
      return '<section class="ecran fin"><div class="defile centre">' + SVG.perle('joie saute') + '<h1>Séance finie, ' + html(p.nom) + ' !</h1><div class="trio">' +
        '<div class="j"><b>' + b.justes + ' / ' + b.total + '</b><span>justes du premier coup</span></div><div class="tm"><b>' + duree(b.secondes) + '</b><span>de séance</span></div>' +
        '<div class="n"><b>+ ' + b.nouveauxSus + '</b><span>' + (b.nouveauxSus > 1 ? 'nouveaux calculs sus' : 'nouveau calcul su') + '</span></div></div><div class="etoiles-fin">' + fois(3, function (k) { return SVG.etoile(k < b.etoiles); }) + '</div>' +
        (b.nouveauPalier ? '<p class="reussi">Étape réussie ! La suite : ' + b.nouveauPalier.titre + '</p>' : b.valide ? '<p class="reussi">Tu as fini toutes les additions, bravo !</p>' : '') + '</div><div class="pied">' +
        (b.journeeFinie ? bouton('Continuer', 'journee', 'large') : bouton('Revenir au chemin', 'chemin', 'large') + bouton('Encore une ?', 'encore', 'large blanc')) + '</div></section>';
    },

    /* 7 · Fin de journée */
    journee: function () {
      var p = profil();
      return '<section class="ecran journee"><div class="defile centre">' + SVG.perle('dort') + '<h1>Fini pour aujourd\'hui !</h1><p>À demain, ' + html(p.nom) + '. Tu as calculé ' + M.accord(M.minutes(p, aujourdhui()), 'minute') + '.</p></div><div class="pied">' + bouton('Au revoir', 'qui', 'large') + '</div></section>';
    },

    /* 8 · Les parents */
    cadenas: function () {
      return '<section class="ecran exo"><div class="haut">' + icone('retour', 'qui', 'Retour') + '<span class="titre-haut">Pour les parents</span><span class="icone"></span></div><div class="scene"><p class="consigne">Résolvez ce calcul pour ouvrir l\'espace parent.</p>' +
        ligne([S.cad.a, '×', S.cad.b, '='].map(morceau).concat(kase(S.cad.v, S.cad.etat || 'active')), 'moyen') + '</div>' + pave() + '<div class="pied">' + bouton('Ouvrir', 'ouvrir', 'large', S.cad.v ? '' : 'disabled') + '</div></section>';
    },
    enfant: function () {
      var f = S.form, neuf = !f.id;
      return '<section class="ecran formulaire"><div class="haut">' + icone('retour', 'annuler', 'Retour') + '<span class="titre-haut">' + (neuf ? 'Ajouter un enfant' : 'Modifier') + '</span><span class="icone"></span></div><div class="defile">' +
        '<label for="nom">Son prénom</label><input id="nom" type="text" maxlength="14" autocomplete="off" value="' + html(f.nom) + '">' +
        '<h2>Son animal</h2><div class="animaux">' + [['chouette', 0], ['lapin', 1], ['chouette', 3], ['lapin', 2]].map(function (x) {
          return '<button class="animal" data-a="animal" data-n="' + x[0] + '" data-i="' + x[1] + '" aria-pressed="' + (f.animal === x[0] && f.fond === x[1]) + '" aria-label="' + x[0] + '">' + avatar({ animal: x[0], fond: x[1] }, 'av') + '</button>'; }).join('') + '</div>' +
        (neuf ? '<h2>Où en est-il ?</h2><div class="niveaux">' + NIVEAUX.map(function (n, i) { return '<button class="niveau" data-a="niveau" data-i="' + i + '" aria-pressed="' + (f.niveau === i) + '"><b>' + n.titre + '</b><span>' + n.texte + '</span></button>'; }).join('') + '</div><p class="note">Vous pourrez changer l\'étape, la durée et le reste à tout moment dans l\'espace parent.</p>' : '') +
        '</div><div class="pied">' + bouton('Enregistrer', 'enregistrer', 'large') + '</div></section>';
    },
    parent: function () {
      var haut = '<section class="ecran parent"><div class="haut"><span class="titre-haut fort">Espace parent</span>' + bouton('Fermer', 'qui', 'blanc petit') + '</div><div class="defile">';
      var p = profil(S.onglet) || famille.profils[0], j = aujourdhui();
      if (!p) return haut + '<p>Aucun enfant pour l\'instant.</p>' + bouton('Ajouter un enfant', 'ajouter', 'large') + '</div></section>';
      S.onglet = p.id;
      var n = { su: 0, enCours: 0, fragile: 0, pasVu: 0 }, t = '<span class="e">+</span>' + fois(11, function (b) { return '<span class="e">' + b + '</span>'; });
      for (var a = 0; a <= 10; a++) { t += '<span class="e">' + a + '</span>'; for (var b = 0; b <= 10; b++) { var s = M.etat(p, M.calcul(a, b)).statut, k = a + '+' + b; n[s]++;
        t += '<button class="' + s + (S.caseChoisie === k ? ' choisi' : '') + '" data-a="case" data-k="' + k + '" aria-label="' + a + ' + ' + b + '"></button>'; } }
      var c = S.caseChoisie && S.caseChoisie.split('+').map(Number), tm = M.tempsMoyen(p), err = M.erreursQuiReviennent(p), dort = M.dort(p, j), jours = M.serie(p, j);
      var sem = [6, 5, 4, 3, 2, 1, 0].map(function (d) { var m = Math.round((p.secondes[j - d] || 0) / 60);
        return '<div' + (d ? '' : ' class="auj"') + '><em>' + (m || '') + '</em><i class="' + (m ? '' : 'zero') + '" style="height:' + (m ? Math.max(6, Math.min(m, 30) / 30 * 100) * 0.07 : 0.3) + 'rem"></i><span>' + ['di', 'lu', 'ma', 'me', 'je', 've', 'sa'][M.jourDeSemaine(j - d) - 1] + '</span></div>'; }).join('');
      return haut + '<div class="onglets">' + famille.profils.map(function (x) { return '<button data-a="onglet" data-p="' + x.id + '" aria-pressed="' + (x === p) + '">' + html(x.nom) + '</button>'; }).join('') + '<button class="plus" data-a="ajouter" aria-label="Ajouter un enfant">+</button></div>' +
        (S.plein ? '<p class="alerte">Le téléphone n\'a plus de place : la progression n\'est plus enregistrée. Libérez un peu d\'espace.</p>' : '') +
        '<div class="bloc"><h2>Réglages ' + de(p.nom) + '</h2>' +
        '<div class="reglage haute"><label for="etape">Étape du chemin</label><select id="etape">' + M.PALIERS.map(function (x, i) { return '<option value="' + x.id + '"' + (x.id === p.palier ? ' selected' : '') + '>' + (i + 1) + '. ' + x.titre + ' (' + x.exemple + ')</option>'; }).join('') + '</select></div>' +
        '<div class="reglage haute"><span>Durée par jour</span>' + segments('duree', [[5, '5 min'], [10, '10 min'], [15, '15 min'], [20, '20 min'], [30, '30 min']], p.duree) + '</div>' +
        '<div class="reglage haute"><span>Pour répondre' + (M.palierDe(p).trois ? '' : '<small>Les trois réponses servent aux trois premières étapes.</small>') + '</span>' + segments('trois', [[1, 'Trois réponses'], [0, 'Clavier']], p.trois ? 1 : 0) + '</div>' +
        '<div class="reglage"><span>Un calcul est su s\'il est juste en moins de</span><span class="pas"><button data-a="seuil" data-n="-1" aria-label="moins">−</button><b>' + p.seuil + ' s</b><button data-a="seuil" data-n="1" aria-label="plus">+</button></span></div>' +
        '<div class="reglage"><span>' + (dort ? html(p.nom) + ' a fini sa journée' : html(p.nom) + ' peut jouer aujourd\'hui') + '</span>' + (dort ? bouton('Rouvrir', 'rouvrir', 'petit') : '') + '</div>' +
        '<div class="reglage"><span>Prénom et animal</span>' + bouton('Modifier', 'modifier', 'blanc petit') + '</div></div>' +
        '<div class="bloc"><h2>Sa table des additions</h2><p class="gris">' + n.su + ' calculs sus sur 121. Touchez une case pour le détail.</p><div class="table">' + t + '</div><div class="legende"><span><i class="su"></i>su (' + n.su + ')</span><span><i class="enCours"></i>en cours (' + n.enCours + ')</span><span><i class="fragile"></i>fragile (' + n.fragile + ')</span><span><i class="pasVu"></i>pas vu (' + n.pasVu + ')</span></div>' +
        '<p class="detail">' + (c ? M.detail(p, M.calcul(c[0], c[1])) : '') + '</p></div>' +
        '<div class="bloc"><h2>Minutes par jour</h2><div class="semaine">' + sem + '</div></div>' +
        '<div class="bloc chiffres"><div><b>' + (tm === null ? 'pas encore' : tm.toFixed(1).replace('.', ',') + ' s') + '</b><span>temps moyen de réponse</span></div><div><b>' + jours + '</b><span>' + (jours > 1 ? 'jours' : 'jour') + ' de suite</span></div></div>' +
        '<div class="bloc"><h2>Erreurs qui reviennent</h2>' + (err.length ? err.map(function (x) { return '<p>' + x.calcul + ' donne souvent <b class="orange">' + x.reponse + '</b></p>'; }).join('') : '<p class="gris">Aucune pour l\'instant.</p>') + '</div>' +
        '<div class="bloc"><h2>L\'appli</h2><div class="reglage"><span>Cloche de fin de séance</span>' + segments('sons', [[1, 'Oui'], [0, 'Non']], famille.sons ? 1 : 0) + '</div>' +
        (installee() ? '' : '<div class="reglage"><span>Icône sur l\'écran d\'accueil' + (S.installer ? '' : '<small>Dans le menu ⋮ du navigateur : « Ajouter à l\'écran d\'accueil ».</small>') + '</span>' + (S.installer ? bouton('Installer', 'installer', 'petit') : '') + '</div>') +
        '<div class="reglage"><span>Remettre ' + html(p.nom) + ' à zéro</span>' + bouton('Effacer', 'effacer', 'blanc petit danger') + '</div><div class="reglage"><span>Retirer ' + html(p.nom) + ' de l\'appli</span>' + bouton('Retirer', 'retirer', 'blanc petit danger') + '</div></div></div></section>';
    }
  };

  function segments(action, l, choisi) { return '<span class="seg">' + l.map(function (x) { return '<button data-a="' + action + '" data-n="' + x[0] + '" aria-pressed="' + (x[0] === choisi) + '">' + x[1] + '</button>'; }).join('') + '</span>'; }
  function installee() { return !!(window.matchMedia && matchMedia('(display-mode: standalone)').matches); }

  /* ---------- les morceaux d'une question ---------- */
  function morceau(x) { return /^[0-9]+$/.test(x) ? '<span>' + x + '</span>' : '<span class="op">' + x + '</span>'; }
  function kase(v, etat) { return '<span class="case ' + etat + (v === '' && etat === 'active' ? ' vide' : '') + '">' + v + '</span>'; }
  function ligne(l, cl) { return '<div class="calc ' + (cl || '') + '">' + l.join('') + '</div>'; }
  function pave() { return '<div class="pave">' + [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button class="t" data-a="chiffre" data-n="' + n + '">' + n + '</button>'; }).join('') + '<span class="t rien"></span><button class="t" data-a="chiffre" data-n="0">0</button><button class="t eff" data-a="efface" aria-label="Effacer">' + SVG.effacer() + '</button></div>'; }
  function cadre(n, ajout, cles) { return '<span class="cadre10">' + fois(10, function (k) { return '<i class="' + (k < n ? 'u' : '') + (ajout && k >= n - ajout || cles && k >= cles ? ' cle' : '') + '"></i>'; }) + '</span>'; }
  function groupe(n) { return '<span class="groupe">' + fois(n, function () { return '<i></i>'; }) + '</span>'; }
  function barrette() { return '<span class="barrette">' + fois(10, function () { return '<i></i>'; }) + '</span>'; }
  function materiel(n) { return '<span class="materiel"><span>' + fois(Math.floor(n / 10), barrette) + '</span>' + (n % 10 ? '<span class="unites">' + fois(n % 10, function () { return '<i></i>'; }) + '</span>' : '') + '</span>'; }
  function perles(a, b) {
    var grand = a > 10 || b > 10, t = function (n, gauche) { return grand ? materiel(n) : n === 10 ? barrette() : gauche ? cadre(n) : groupe(n); };
    return '<div class="perles' + (!grand && (a === 10 || b === 10 || b > 3) ? ' pile' : '') + '">' + t(a, true) + '<span class="et">+</span>' + t(b, false) + '</div>';
  }
  /* Une erreur qui passe la dizaine : les perles reviennent, celles qui complètent à 10 sont cerclées. */
  function explicable(c) { return c.a + c.b > 10 && c.a < 10 && c.b < 10; }
  function explication(c) { var g = Math.max(c.a, c.b), r = c.a + c.b - 10; return '<div class="perles pile">' + cadre(10, 0, g) + '<span class="et">+</span>' + groupe(r) + '</div>'; }
  function couleurs(n) { return '<span>' + (n >= 10 ? '<b class="d">' + Math.floor(n / 10) + '</b>' : '') + '<b class="u">' + n % 10 + '</b></span>'; }

  function scene(e) {
    var a = e.calcul.a, b = e.calcul.b, q = S.q, faux = S.retour && !S.retour.juste, large = a + b > 99 || a > 9 && b > 9;
    var c = function (i) { return kase(q.v[i], q.etats[i] || (i === q.i || q.v[i] !== '' && e.type === 'colonnes' ? 'active' : 'attend')); };
    var texte = function () { return [morceau(String(a)), morceau('+'), morceau(String(b)), morceau('=')]; };
    if (e.type === 'cache') return '<p class="consigne">Quel nombre manque ?</p>' + ligne([morceau(String(a)), morceau('+'), c(0), morceau('='), morceau(String(a + b))], 'moyen');
    if (e.type === 'pasAPas') return '<p class="rappel">' + a + ' + ' + b + ' = ?</p>' + e.saisies.map(function (s, i) { return ligne(s.gauche.split(' ').map(morceau).concat(morceau('='), c(i)), 'petit' + (i > q.i ? ' attend' : '')); }).join('');
    if (e.type === 'colonnes') { var A = String(a).split(''), B = String(b).split(''), k = ['h', 'd', 'u'];
      return '<p class="consigne">' + M.consigneColonnes(Math.min(q.i, 4)) + '</p><div class="colonnes"><span></span><span class="tete h">c</span><span class="tete d">d</span><span class="tete u">u</span><span></span><span class="ret">' + c(3) + '</span><span class="ret">' + c(1) + '</span><span class="ret"></span>' +
        '<span></span>' + A.map(function (x, i) { return '<span class="' + k[i] + '">' + x + '</span>'; }).join('') + '<span class="op">+</span>' + B.map(function (x, i) { return '<span class="' + k[i] + '">' + x + '</span>'; }).join('') + '<span class="trait"></span><span></span><span class="res">' + c(4) + '</span><span class="res">' + c(2) + '</span><span class="res">' + c(0) + '</span></div>'; }
    if (e.type === 'trois') return perles(a, b) + ligne(texte().concat(kase(S.retour ? String(a + b) : '', S.retour ? (faux ? 'ko' : 'ok') : 'active')), 'petit') +
      '<div class="trois">' + e.choix.map(function (n) { return '<button class="choix" data-a="choix" data-n="' + n + '" aria-pressed="' + (q.choisi === n) + '">' + n + '</button>'; }).join('') + '</div>';
    var dessin = faux && explicable(e.calcul) ? explication(e.calcul) : e.type === 'perles' ? perles(a, b) : '';
    if (e.couleurs && !dessin) return ligne([couleurs(a), morceau('+'), couleurs(b), morceau('='), c(0)], 'petit');
    return dessin + ligne(texte().concat(c(0)), dessin || large ? 'petit' : a > 9 || b > 9 ? 'moyen' : '');
  }
  function bandeau() {
    var r = S.retour; if (!r) return '';
    return '<div class="bandeau ' + (r.juste ? 'juste' : 'faux') + '"><div class="bandeau-l">' + SVG.perle(r.juste ? 'joie saute' : 'penche') + '<div><h3>' + (r.juste ? 'Bravo !' : 'La réponse, c\'est ' + r.reponse) + '</h3>' + (r.juste ? '' : '<p>' + r.strategie + '</p>') + '</div></div>' +
      bouton(r.juste ? 'Continuer' : 'Compris', 'continuer', 'large ' + (r.juste ? 'vert' : 'orange')) + '</div>';
  }

  /* ---------- la séance ---------- */
  function lancer(rang) {
    var p = profil();
    S.seance = new M.Seance(p, aujourdhui(), rang); S.debut = Date.now(); S.bilan = null;
    // la voix de toute la séance se charge pendant qu'il joue : la question, puis l'explication s'il se trompe
    var t = [D.bravo];
    S.seance.liste.forEach(function (e) { t.push(M.texteDit(e, 0)); if (e.type === 'pasAPas') t.push(M.texteDit(e, 1)); });
    S.seance.liste.forEach(function (e) { t.push(D.reponse({ reponse: M.reponseTexte(e), strategie: M.strategieTexte(e) })); });
    V.preparer(t);
    poser();
  }
  function poser() {
    var e = S.seance.courant();
    S.q = { v: e.saisies.map(function () { return ''; }), etats: [], i: 0, choisi: null }; S.retour = null; S.t0 = Date.now();
    aller('exo'); V.dire(M.texteDit(e, 0));
  }
  function pret(e) {
    if (S.retour) return false;
    return e.type === 'trois' ? S.q.choisi !== null : e.type === 'colonnes' ? S.q.v.every(function (x) { return x !== ''; }) : S.q.v[S.q.i] !== '';
  }
  function verifier() {
    var e = S.seance.courant(), q = S.q, donnees, i;
    if (!pret(e)) return;
    // pas à pas : une première étape juste fait passer à la seconde, sans rien enregistrer
    if (e.type === 'pasAPas' && q.i < e.saisies.length - 1 && Number(q.v[q.i]) === e.saisies[q.i].attendu) { q.etats[q.i] = 'ok'; q.i++; rendre(); V.dire(M.texteDit(e, q.i)); return; }
    donnees = e.type === 'trois' ? [q.choisi] : e.type === 'pasAPas' ? q.v.slice(0, q.i + 1).map(Number) : q.v.map(Number);
    var r = S.retour = S.seance.repondre(profil(), donnees, (Date.now() - S.t0) / 1000);
    for (i = 0; i < q.v.length; i++) {
      if (r.juste) q.etats[i] = 'ok';
      else if (e.type === 'colonnes' || i <= q.i) { q.v[i] = String(e.saisies[i].attendu); if (e.type === 'colonnes' || i === q.i) q.etats[i] = 'ko'; }
    }
    garder(); rendre(); V.dire(r.juste ? D.bravo : D.reponse(r));
  }
  function continuer() {
    if (!S.retour) return;
    S.seance.index++;
    if (S.seance.courant()) { poser(); return; }
    S.bilan = S.seance.terminer(profil(), (Date.now() - S.debut) / 1000); S.seance = null; S.retour = null; garder();
    aller('fin'); V.dire(D.seanceFinie(S.bilan.justes, S.bilan.total), null, famille.sons ? V.cloche() : 0);
  }
  /** Quitter en cours de séance : le temps passé compte quand même pour la journée. */
  function fermer() {
    if (S.seance) { var p = profil(), j = S.seance.jour; p.secondes[j] = (p.secondes[j] || 0) + Math.min(1800, Math.round((Date.now() - S.debut) / 1000)); garder(); }
    S.seance = null; S.retour = null; S.astuce = null; V.taire(); aller('chemin');
  }
  function verifierAstuce() {
    var a = M.ASTUCES[S.astuce.id], x = a.etapes[S.astuce.etape], moi = S.astuce;
    if (!moi.v || moi.etat) return;
    var juste = Number(moi.v) === x.attendu; moi.etat = juste ? 'ok' : 'ko'; rendre();
    if (!juste) V.dire(D.regarde);
    setTimeout(function () {
      if (S.astuce !== moi) return;
      if (juste) moi.etape++;
      moi.v = ''; moi.etat = null; rendre();
      if (juste) V.dire(moi.etape < a.etapes.length ? a.etapes[moi.etape].consigne : D.recap(a));
    }, juste ? 450 : 500);
  }

  /* ---------- le pavé ---------- */
  function taper(n) {
    if (S.ecran === 'exo') { var e = S.seance.courant(), q = S.q; if (S.retour || e.type === 'trois') return;
      if (e.type === 'colonnes') { q.v[q.i] = n; if (q.i < q.v.length - 1) q.i++; } else if (q.v[q.i].length < 3) q.v[q.i] += n; else return;
    } else if (S.ecran === 'decouverte') { if (S.astuce.etat || S.astuce.v.length > 1) return; S.astuce.v += n; }
    else if (S.ecran === 'cadenas') { if (S.cad.v.length > 3) return; S.cad.v += n; } else return;
    rendre();
  }
  function effacer() {
    if (S.ecran === 'exo') { var q = S.q; if (S.retour) return;
      if (S.seance.courant().type === 'colonnes' && q.v[q.i] === '' && q.i > 0) q.i--;
      q.v[q.i] = q.v[q.i].slice(0, -1);
    } else if (S.ecran === 'decouverte') S.astuce.v = S.astuce.v.slice(0, -1);
    else if (S.ecran === 'cadenas') S.cad.v = S.cad.v.slice(0, -1);
    else return;
    rendre();
  }

  /* ---------- ce que fait chaque bouton ---------- */
  function regler(f) { f(profil(S.onglet)); garder(); rendre(); }
  function champNom() { var c = document.getElementById('nom'); if (c && S.form) S.form.nom = c.value; }
  function retourQui() { S.id = null; S.seance = null; S.form = null; aller('qui'); if (famille.profils.length) V.dire(D.quiJoue); }
  var ACTIONS = {
    qui: retourQui,
    profil: function (b) { var p = profil(b.getAttribute('data-p'));
      if (M.dort(p, aujourdhui())) { b.className += ' non'; setTimeout(function () { b.className = b.className.replace(' non', ''); }, 350); dirNom(D.aDemain, p); return; }
      S.id = p.id; aller('chemin'); dirNom(D.bonjour, p); },
    chemin: function () { aller('chemin'); },
    jour: function () { var id = M.palierDe(profil()).astuce;
      if (id && profil().astuces.indexOf(id) < 0) { S.astuce = { id: id, etape: 0, v: '' }; aller('decouverte'); V.dire(M.ASTUCES[id].etapes[0].consigne); } else lancer(); },
    rejouer: function (b) { lancer(Number(b.getAttribute('data-i'))); },
    encore: function () { lancer(); },
    amoi: function () { profil().astuces.push(S.astuce.id); S.astuce = null; garder(); lancer(); },
    journee: function () { aller('journee'); dirNom(D.finDeJournee, profil()); },
    fermer: fermer, redire: function () { V.redire(); }, verifier: verifier, continuer: continuer, 'verifier-astuce': verifierAstuce,
    chiffre: function (b) { taper(b.getAttribute('data-n')); }, efface: effacer,
    choix: function (b) { if (S.retour) return; S.q.choisi = Number(b.getAttribute('data-n')); rendre(); V.dire(String(S.q.choisi)); },

    cadenas: function () { S.cad = { a: 12 + Math.floor(Math.random() * 18), b: 11 + Math.floor(Math.random() * 19), v: '' }; V.taire(); aller('cadenas'); },
    ouvrir: function () { if (Number(S.cad.v) === S.cad.a * S.cad.b) { S.caseChoisie = null; aller('parent'); return; }
      var moi = S.cad; moi.etat = 'ko'; rendre(); setTimeout(function () { moi.v = ''; moi.etat = null; if (S.cad === moi && S.ecran === 'cadenas') rendre(); }, 500); },
    ajouter: function () { var n = famille.profils.length; S.form = { nom: '', animal: n % 2 ? 'chouette' : 'lapin', fond: n % 2 ? 0 : 1, niveau: 0 }; aller('enfant'); },
    modifier: function () { var p = profil(S.onglet); S.form = { id: p.id, nom: p.nom, animal: p.animal, fond: p.fond }; aller('enfant'); },
    animal: function (b) { champNom(); S.form.animal = b.getAttribute('data-n'); S.form.fond = Number(b.getAttribute('data-i')); rendre(); },
    niveau: function (b) { champNom(); S.form.niveau = Number(b.getAttribute('data-i')); rendre(); },
    annuler: function () { S.form = null; aller(famille.profils.length ? 'parent' : 'qui'); },
    enregistrer: function () { champNom(); var f = S.form, nom = f.nom.trim(), p;
      if (!nom) { message('Écrivez d\'abord son prénom.'); document.getElementById('nom').focus(); return; }
      if (f.id) { p = profil(f.id); p.nom = nom; p.animal = f.animal; p.fond = f.fond; S.form = null; garder(); aller('parent'); return; }
      var n = NIVEAUX[f.niveau];
      p = M.nouveauProfil({ id: 'e' + Date.now(), nom: nom, animal: f.animal, fond: f.fond, palier: n.palier, trois: n.trois, seuil: n.seuil, duree: n.duree });
      famille.profils.push(p); S.form = null; garder();
      // le navigateur peut effacer ce qu'il garde quand la place manque : on lui demande de ne pas le faire
      if (navigator.storage && navigator.storage.persist) navigator.storage.persist();
      aller('qui'); message(html(nom) + ' est ajouté. Le cadenas, en haut, ouvre les réglages.'); },
    onglet: function (b) { S.onglet = b.getAttribute('data-p'); S.caseChoisie = null; rendre(); },
    'case': function (b) { S.caseChoisie = b.getAttribute('data-k'); rendre(); },
    duree: function (b) { regler(function (p) { p.duree = Number(b.getAttribute('data-n')); }); },
    trois: function (b) { regler(function (p) { p.trois = b.getAttribute('data-n') === '1'; }); },
    seuil: function (b) { regler(function (p) { p.seuil = Math.min(12, Math.max(2, p.seuil + Number(b.getAttribute('data-n')))); }); },
    sons: function (b) { famille.sons = b.getAttribute('data-n') === '1'; garder(); rendre(); },
    rouvrir: function () { regler(function (p) { p.reveilleLe = aujourdhui(); }); message(html(profil(S.onglet).nom) + ' peut rejouer aujourd\'hui.'); },
    installer: function () { var i = S.installer; S.installer = null; i.prompt(); rendre(); },
    effacer: function () { var p = profil(S.onglet); if (!confirm('Effacer tous les progrès de ' + p.nom + ' ? Ses réglages restent.')) return;
      var neuf = M.nouveauProfil(p); famille.profils[famille.profils.indexOf(p)] = neuf; S.caseChoisie = null; garder(); message('Les progrès de ' + html(p.nom) + ' sont effacés.'); },
    retirer: function () { var p = profil(S.onglet); if (!confirm('Retirer ' + p.nom + ' et tous ses progrès ?')) return;
      famille.profils.splice(famille.profils.indexOf(p), 1); S.onglet = null; garder(); rendre(true); }
  };
  document.addEventListener('click', function (ev) {
    V.reveiller();
    var b = ev.target; while (b && b !== app && !(b.getAttribute && b.getAttribute('data-a'))) b = b.parentNode;
    if (b && b !== app && b.getAttribute && !b.disabled) ACTIONS[b.getAttribute('data-a')](b);
  });
  document.addEventListener('change', function (ev) { if (ev.target.id === 'etape') regler(function (p) { p.palier = ev.target.value; }); });
  document.addEventListener('keydown', function (ev) {
    if (S.ecran === 'enfant') { if (ev.key === 'Enter') ACTIONS.enregistrer(); return; }
    if (/^[0-9]$/.test(ev.key)) taper(ev.key); else if (ev.key === 'Backspace') effacer();
  });

  /* ---------- le bouton Retour du téléphone : l'écran d'avant, jamais la sortie en pleine séance ---------- */
  var RETOUR = { exo: fermer, decouverte: fermer, chemin: retourQui, fin: function () { aller('chemin'); }, journee: retourQui, cadenas: retourQui, parent: retourQui, enfant: function () { ACTIONS.annuler(); } };
  history.replaceState({ perles: 0 }, ''); history.pushState({ perles: 1 }, '');
  window.addEventListener('popstate', function () {
    if (!RETOUR[S.ecran]) { history.back(); return; }
    RETOUR[S.ecran](); history.pushState({ perles: 1 }, '');
  });

  /* ---------- la taille : tout se mesure en rem, 1rem = 10 points sur un écran de 360 × 640 ---------- */
  function mesurer() {
    // le clavier du téléphone réduit la fenêtre : on ne rétrécit pas tout pendant qu'un prénom s'écrit
    if (document.activeElement && document.activeElement.id === 'nom') return;
    var l = window.innerWidth, h = window.innerHeight;
    document.documentElement.style.fontSize = Math.max(6, Math.min(l / 36, h / 60, 17)) + 'px';
    app.style.height = h + 'px';
    document.body.className = l > h && h < 480 ? 'couche' : '';
  }
  window.addEventListener('resize', mesurer);
  document.addEventListener('focusout', function () { setTimeout(mesurer, 300); });
  // l'appli laissée ouverte la nuit : le lendemain, un enfant endormi se réveille
  document.addEventListener('visibilitychange', function () { if (document.hidden) V.taire(); else if (S.ecran === 'qui') rendre(); });
  window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); S.installer = e; if (S.ecran === 'parent') rendre(); });

  mesurer(); rendre(true);
  if ('serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost' && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () { /* sans réserve, l'appli marche en ligne */ });
})();
