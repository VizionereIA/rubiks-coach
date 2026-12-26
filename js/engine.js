/* Moteur du cube : validation d'un état, méthode débutant par étapes, mélanges.
   Fonctionne dans le navigateur (window.Engine) et sous Node (tests). */
(function (root) {
  'use strict';
  var Cube = root.Cube || require('./cube.js');

  // Indices des 54 stickers, ordre U R F D L B (convention Kociemba)
  var CORNER_FACELET = [
    [8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
    [29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]
  ];
  var EDGE_FACELET = [
    [5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
    [30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]
  ];
  var CORNER_COLOR = [
    ['U', 'R', 'F'], ['U', 'F', 'L'], ['U', 'L', 'B'], ['U', 'B', 'R'],
    ['D', 'F', 'R'], ['D', 'L', 'F'], ['D', 'B', 'L'], ['D', 'R', 'B']
  ];
  var EDGE_COLOR = [
    ['U', 'R'], ['U', 'F'], ['U', 'L'], ['U', 'B'], ['D', 'R'], ['D', 'F'],
    ['D', 'L'], ['D', 'B'], ['F', 'R'], ['F', 'L'], ['B', 'L'], ['B', 'R']
  ];
  var SOLVED = 'UUUUUUUUURRRRRRRRRFFFFFFFFFDDDDDDDDDLLLLLLLLLBBBBBBBBB';

  function permParity(p) {
    var seen = [], par = 0;
    for (var i = 0; i < p.length; i++) {
      if (seen[i]) continue;
      var j = i, len = 0;
      while (!seen[j]) { seen[j] = true; j = p[j]; len++; }
      par ^= (len - 1) & 1;
    }
    return par;
  }

  /* Vérifie qu'une chaîne de 54 lettres décrit un cube réel.
     Retour : { ok, cube } ou { ok:false, errors:[{msg, facelets}] } */
  function parse(str) {
    var errors = [], i, j;
    if (!str || str.length !== 54) return { ok: false, errors: [{ msg: 'Il manque des cases.', facelets: [] }] };
    var count = {};
    for (i = 0; i < 54; i++) count[str[i]] = (count[str[i]] || 0) + 1;
    'URFDLB'.split('').forEach(function (c) {
      if ((count[c] || 0) !== 9) errors.push({ kind: 'count', face: c, n: count[c] || 0, facelets: [] });
    });
    var cp = [], co = [], ep = [], eo = [], usedC = {}, usedE = {};
    for (i = 0; i < 8; i++) {
      var f = CORNER_FACELET[i], ori = -1;
      for (var o = 0; o < 3; o++) if (str[f[o]] === 'U' || str[f[o]] === 'D') { ori = o; break; }
      var found = -1;
      if (ori >= 0) {
        var c0 = str[f[ori]], c1 = str[f[(ori + 1) % 3]], c2 = str[f[(ori + 2) % 3]];
        for (j = 0; j < 8; j++) {
          if (CORNER_COLOR[j][0] === c0 && CORNER_COLOR[j][1] === c1 && CORNER_COLOR[j][2] === c2) found = j;
        }
      }
      if (found < 0 || usedC[found]) errors.push({ kind: found < 0 ? 'corner' : 'dupcorner', facelets: f.slice() });
      else { usedC[found] = true; }
      cp[i] = found; co[i] = ori;
    }
    for (i = 0; i < 12; i++) {
      var e = EDGE_FACELET[i], a = str[e[0]], b = str[e[1]], fe = -1, fo = 0;
      for (j = 0; j < 12; j++) {
        if (EDGE_COLOR[j][0] === a && EDGE_COLOR[j][1] === b) { fe = j; fo = 0; }
        if (EDGE_COLOR[j][0] === b && EDGE_COLOR[j][1] === a) { fe = j; fo = 1; }
      }
      if (fe < 0 || usedE[fe]) errors.push({ kind: fe < 0 ? 'edge' : 'dupedge', facelets: e.slice() });
      else { usedE[fe] = true; }
      ep[i] = fe; eo[i] = fo;
    }
    if (errors.length) return { ok: false, errors: errors };
    var twist = co.reduce(function (s, x) { return s + x; }, 0) % 3;
    var flip = eo.reduce(function (s, x) { return s + x; }, 0) % 2;
    if (twist) errors.push({ kind: 'twist', facelets: [] });
    if (flip) errors.push({ kind: 'flip', facelets: [] });
    if (permParity(cp) !== permParity(ep)) errors.push({ kind: 'parity', facelets: [] });
    if (errors.length) return { ok: false, errors: errors };
    return { ok: true, cube: Cube.fromString(str) };
  }

  /* ---------- Outils de formules ---------- */
  var CYC = { R: 'B', B: 'L', L: 'F', F: 'R', U: 'U', D: 'D' };
  function conj(alg, k) {
    return alg.split(' ').map(function (m) {
      var f = m[0];
      for (var i = 0; i < k; i++) f = CYC[f];
      return f + m.slice(1);
    }).join(' ');
  }
  function inverse(alg) {
    return alg.split(' ').reverse().map(function (m) {
      if (m.length === 1) return m + "'";
      if (m[1] === "'") return m[0];
      return m;
    }).join(' ');
  }
  /* Fusionne les mouvements consécutifs de la même face (U U -> U2, U U' -> rien) */
  function simplify(moves) {
    var out = [];
    moves.forEach(function (m) {
      var n = m.length === 1 ? 1 : (m[1] === '2' ? 2 : 3);
      if (out.length && out[out.length - 1][0] === m[0]) {
        var p = out.pop();
        var pn = p.length === 1 ? 1 : (p[1] === '2' ? 2 : 3);
        var t = (pn + n) % 4;
        if (t) out.push(m[0] + ['', '', '2', "'"][t]);
      } else out.push(m);
    });
    return out;
  }

  var U_ITEMS = [
    { alg: 'U', turn: true }, { alg: "U'", turn: true }, { alg: 'U2', turn: true }
  ];
  /* Variantes d'une formule selon la face que l'on tient devant soi (k quarts de tour du cube entier).
     On essaie d'abord l'orientation actuelle pour éviter de tourner le cube. */
  function withConj(alg, name, viewK) {
    var r = [];
    [0, 1, 3, 2].forEach(function (d) {
      var k = ((viewK || 0) + d) % 4;
      r.push({ alg: conj(alg, k), name: name, k: k, base: alg });
    });
    return r;
  }
  function fixed(alg, name) { return [{ alg: alg, name: name, k: 0, base: alg }]; }

  function sigPieces(c, edges, corners) {
    var s = '', i;
    for (i = 0; i < 12; i++) if (edges[c.ep[i]]) s += String.fromCharCode(65 + c.ep[i]) + i + c.eo[i] + ',';
    for (i = 0; i < 8; i++) if (corners[c.cp[i]]) s += String.fromCharCode(97 + c.cp[i]) + i + c.co[i] + ',';
    return s;
  }
  function solvedPieces(c, edges, corners) {
    var i;
    for (i = 0; i < 12; i++) if (edges[i] && (c.ep[i] !== i || c.eo[i] !== 0)) return false;
    for (i = 0; i < 8; i++) if (corners[i] && (c.cp[i] !== i || c.co[i] !== 0)) return false;
    return true;
  }

  /* Recherche en largeur sur une liste d'actions (tours du dessus et formules) */
  function bfs(cube, items, sig, goal, maxDepth) {
    if (goal(cube)) return [];
    var frontier = [{ c: cube, path: [] }];
    var seen = {};
    seen[sig(cube)] = true;
    for (var d = 1; d <= maxDepth; d++) {
      var next = [];
      for (var n = 0; n < frontier.length; n++) {
        var node = frontier[n];
        var last = node.path.length ? node.path[node.path.length - 1] : null;
        for (var k = 0; k < items.length; k++) {
          var it = items[k];
          if (last && last.turn && it.turn) continue;
          if (last && last.face && it.face && last.face === it.face) continue;
          var c = node.c.clone();
          c.move(it.alg);
          var path = node.path.concat([it]);
          if (goal(c)) return path;
          var s = sig(c);
          if (!seen[s]) { seen[s] = true; next.push({ c: c, path: path }); }
        }
      }
      frontier = next;
      if (!frontier.length) break;
    }
    return null;
  }

  var FACE_MOVES = [];
  'URFDLB'.split('').forEach(function (f) {
    ['', "'", '2'].forEach(function (s) { FACE_MOVES.push({ alg: f + s, face: f }); });
  });

  var STAGES = [
    { id: 'cross', title: 'Croix du bas' },
    { id: 'corners', title: 'Coins du bas' },
    { id: 'middle', title: 'Couronne du milieu' },
    { id: 'ycross', title: 'Croix du haut' },
    { id: 'yedges', title: 'Arêtes du haut à leur place' },
    { id: 'ycorners', title: 'Coins du haut à leur place' },
    { id: 'orient', title: 'Coins du haut dans le bon sens' }
  ];

  function set(list) { var o = {}; list.forEach(function (x) { o[x] = true; }); return o; }
  var D_EDGES = [4, 5, 6, 7], D_CORNERS = [4, 5, 6, 7], MID = [8, 9, 10, 11];

  /* Nombre d'étapes déjà terminées (0 à 7) */
  function progress(c) {
    if (!solvedPieces(c, set(D_EDGES), {})) return 0;
    if (!solvedPieces(c, set(D_EDGES), set(D_CORNERS))) return 1;
    if (!solvedPieces(c, set(D_EDGES.concat(MID)), set(D_CORNERS))) return 2;
    var i;
    for (i = 0; i < 4; i++) if (c.ep[i] > 3 || c.eo[i] !== 0) return 3;
    // les arêtes du haut sont à leur place à un tour du dessus près
    var ok = false;
    for (var k = 0; k < 4 && !ok; k++) {
      ok = true;
      for (i = 0; i < 4; i++) if (c.ep[(i + k) % 4] !== i) ok = false;
      if (ok) {
        for (i = 0; i < 4; i++) if (c.cp[(i + k) % 4] !== i) return 5;
        for (i = 0; i < 4; i++) if (c.co[i] !== 0) return 6;
        return 7;
      }
    }
    return 4;
  }

  /* Résout avec la méthode débutant.
     names : fonction lettre de face -> nom de couleur (pour les textes).
     Retour : [{stage, title, steps:[{title, detail, moves:[...]}]}] */
  function solveBeginner(cube0, names) {
    names = names || function (f) { return f; };
    var cube = cube0.clone();
    var out = [];
    function edgeName(e) { return 'l\'arête ' + EDGE_COLOR[e].map(names).join('-'); }
    function cornerName(c) { return 'le coin ' + CORNER_COLOR[c].map(names).join('-'); }
    function pushStage(idx, steps) {
      steps = steps.filter(function (s) { return s.moves.length; });
      if (steps.length) out.push({ stage: idx, id: STAGES[idx].id, title: STAGES[idx].title, steps: steps });
    }
    function apply(moves) { if (moves.length) cube.move(moves.join(' ')); }
    var viewK = 0;
    function pathSteps(path, title, turnText) {
      // regroupe un chemin en étapes lisibles
      return path.map(function (it) {
        var moves = it.alg.split(' ');
        if (!it.turn) viewK = it.k;
        return {
          title: title,
          detail: it.turn ? (turnText || 'Tourne la face du haut pour amener la pièce au-dessus de sa place.') : it.name,
          formula: !it.turn,
          k: it.turn ? null : it.k,
          moves: moves
        };
      });
    }
    function cap(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

    // 1. Croix du bas : une arête à la fois, la plus proche d'abord
    var steps = [], done = [], remaining = D_EDGES.slice(), best, i;
    while (remaining.length) {
      best = null;
      remaining.forEach(function (e) {
        var tracked = set(done.concat([e]));
        var p = bfs(cube, FACE_MOVES,
          function (c) { return sigPieces(c, tracked, {}); },
          function (c) { return solvedPieces(c, tracked, {}); }, 8);
        if (p && (!best || p.length < best.path.length)) best = { e: e, path: p };
      });
      if (!best) throw new Error('croix introuvable');
      var mv = best.path.map(function (it) { return it.alg; });
      steps.push({
        title: cap(edgeName(best.e)),
        detail: 'Amène cette arête en bas, sous le centre ' + names(EDGE_COLOR[best.e][1]) + ', sans défaire les arêtes déjà placées.',
        moves: mv
      });
      apply(mv);
      done.push(best.e);
      remaining.splice(remaining.indexOf(best.e), 1);
    }
    pushStage(0, steps);

    // 2. Coins du bas
    function cornerItems() {
      return U_ITEMS
        .concat(withConj("R U R'", 'Formule du coin : R U R\'. Le coin descend à sa place, devant à droite.', viewK))
        .concat(withConj("F' U' F", 'Formule du coin, version miroir : F\' U\' F. Le coin descend à sa place, devant à droite.', viewK))
        .concat(withConj("R U2 R' U' R U R'", 'Le sticker ' + names('D') + ' regarde vers le haut : formule longue.', viewK));
    }
    steps = []; done = []; remaining = D_CORNERS.slice();
    var crossSet = set(D_EDGES);
    while (remaining.length) {
      best = null;
      remaining.forEach(function (cn) {
        var tracked = set(done.concat([cn]));
        var p = bfs(cube, cornerItems(),
          function (c) { return sigPieces(c, crossSet, tracked); },
          function (c) { return solvedPieces(c, crossSet, tracked); }, 6);
        if (p && (!best || p.length < best.path.length)) best = { c: cn, path: p };
      });
      if (!best) throw new Error('coin introuvable');
      pathSteps(best.path, cap(cornerName(best.c))).forEach(function (s) { steps.push(s); apply(s.moves); });
      done.push(best.c);
      remaining.splice(remaining.indexOf(best.c), 1);
    }
    pushStage(1, steps);

    // 3. Couronne du milieu
    function midItems() {
      return U_ITEMS
        .concat(withConj("U R U' R' U' F' U F", 'Formule d\'insertion vers la droite : l\'arête du haut descend dans la couronne, à droite.', viewK))
        .concat(withConj("U' L' U L U F U' F'", 'Formule d\'insertion vers la gauche : l\'arête du haut descend dans la couronne, à gauche.', viewK));
    }
    steps = []; done = []; remaining = MID.slice();
    var dCornerSet = set(D_CORNERS);
    while (remaining.length) {
      best = null;
      remaining.forEach(function (e) {
        var tracked = set(D_EDGES.concat(done, [e]));
        var p = bfs(cube, midItems(),
          function (c) { return sigPieces(c, tracked, dCornerSet); },
          function (c) { return solvedPieces(c, tracked, dCornerSet); }, 6);
        if (p && (!best || p.length < best.path.length)) best = { e: e, path: p };
      });
      if (!best) throw new Error('arête du milieu introuvable');
      pathSteps(best.path, cap(edgeName(best.e))).forEach(function (s) { steps.push(s); apply(s.moves); });
      done.push(best.e);
      remaining.splice(remaining.indexOf(best.e), 1);
    }
    pushStage(2, steps);

    // 4. Croix du haut
    var p4 = bfs(cube, U_ITEMS.concat(fixed("F R U R' U' F'", 'Formule de la croix : F R U R\' U\' F\'.')),
      function (c) { return '' + c.eo[0] + c.eo[1] + c.eo[2] + c.eo[3]; },
      function (c) { return !c.eo[0] && !c.eo[1] && !c.eo[2] && !c.eo[3]; }, 8);
    if (!p4) throw new Error('croix du haut introuvable');
    steps = pathSteps(p4, 'Former la croix ' + names('U'), 'Tourne la face du haut pour bien placer le dessin ' + names('U') + ' avant la formule.');
    steps.forEach(function (s) { apply(s.moves); });
    pushStage(3, steps);

    // 5. Arêtes du haut à leur place
    var p5 = bfs(cube, U_ITEMS.concat(fixed("R U R' U R U2 R'", 'Formule des arêtes : R U R\' U R U2 R\'.')),
      function (c) { return c.ep.slice(0, 4).join(''); },
      function (c) { return c.ep[0] === 0 && c.ep[1] === 1 && c.ep[2] === 2 && c.ep[3] === 3; }, 8);
    if (!p5) throw new Error('arêtes du haut introuvables');
    steps = pathSteps(p5, 'Aligner les arêtes du haut avec les centres', 'Tourne la face du haut.');
    steps.forEach(function (s) { apply(s.moves); });
    pushStage(4, steps);

    // 6. Coins du haut à leur place
    var cyc = "U R U' L' U R' U' L";
    var p6 = bfs(cube, U_ITEMS
        .concat(fixed(cyc, 'Formule des coins : U R U\' L\' U R\' U\' L. Trois coins tournent entre eux.'))
        .concat(fixed(inverse(cyc), 'Formule des coins, sens inverse : L\' U R U\' L U R\' U\'.')),
      function (c) { return c.ep.slice(0, 4).join('') + c.cp.slice(0, 4).join(''); },
      function (c) {
        for (var z = 0; z < 4; z++) if (c.ep[z] !== z || c.cp[z] !== z) return false;
        return true;
      }, 7);
    if (!p6) throw new Error('coins du haut introuvables');
    steps = pathSteps(p6, 'Mettre chaque coin du haut dans son angle', 'Tourne la face du haut.');
    steps.forEach(function (s) { apply(s.moves); });
    pushStage(5, steps);

    // 7. Orientation des coins du haut
    steps = [];
    var turns = 0;
    for (i = 0; i < 4; i++) {
      var guard = 0;
      var m7 = [];
      while (cube.co[0] !== 0 && guard++ < 3) {
        var twice = ["R'", "D'", 'R', 'D', "R'", "D'", 'R', 'D'];
        m7 = m7.concat(twice);
        cube.move(twice.join(' '));
      }
      if (m7.length) {
        steps.push({
          title: 'Coin en haut, devant, à droite',
          detail: 'Répète la formule R\' D\' R D jusqu\'à ce que le ' + names('U') + ' de ce coin soit en haut. Le bas se défait, c\'est normal : il se refera tout seul.',
          formula: true, k: 0,
          moves: m7
        });
      }
      // y a-t-il encore un coin à orienter ?
      var left = false;
      for (var q = 0; q < 4; q++) if (cube.co[q] !== 0) left = true;
      if (!left) break;
      steps.push({
        title: 'Coin suivant',
        detail: 'Tourne seulement la face du haut pour amener le coin suivant devant à droite. Ne tourne pas le cube entier.',
        k: 0, moves: ['U']
      });
      cube.move('U'); turns++;
    }
    if (turns % 4) {
      var back = [['U'], ['U2'], ["U'"]][3 - (turns % 4)];
      steps.push({ title: 'Dernier tour', detail: 'Remets la face du haut en place.', k: 0, moves: back });
      apply(back);
    }
    // fusionne les tours du haut qui se suivent
    var merged = [];
    steps.forEach(function (s) {
      var prev = merged[merged.length - 1];
      if (prev && !prev.formula && !s.formula) {
        prev.moves = simplify(prev.moves.concat(s.moves));
        prev.title = s.title; prev.detail = s.detail;
      } else merged.push(s);
    });
    pushStage(6, merged);

    if (!cube.isSolved()) throw new Error('résolution incomplète');
    return out;
  }

  function flatten(stages) {
    var m = [];
    stages.forEach(function (st) { st.steps.forEach(function (s) { m = m.concat(s.moves); }); });
    return m;
  }

  /* Mélange aléatoire de n mouvements */
  function scramble(n, rnd) {
    rnd = rnd || Math.random;
    var faces = 'URFDLB', opp = { U: 'D', D: 'U', R: 'L', L: 'R', F: 'B', B: 'F' };
    var out = [];
    while (out.length < n) {
      var f = faces[Math.floor(rnd() * 6)];
      var l1 = out.length ? out[out.length - 1][0] : null;
      var l2 = out.length > 1 ? out[out.length - 2][0] : null;
      if (f === l1) continue;
      if (l1 && opp[f] === l1 && l2 === f) continue;
      out.push(f + ['', "'", '2'][Math.floor(rnd() * 3)]);
    }
    return out;
  }

  var Engine = {
    SOLVED: SOLVED, STAGES: STAGES, CORNER_FACELET: CORNER_FACELET, EDGE_FACELET: EDGE_FACELET,
    parse: parse, solveBeginner: solveBeginner, progress: progress, flatten: flatten,
    scramble: scramble, inverse: inverse, simplify: simplify, conj: conj
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
  else root.Engine = Engine;
})(typeof self !== 'undefined' ? self : this);
