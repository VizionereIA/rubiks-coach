/* Rubik's Coach : logique des écrans */
(function () {
  'use strict';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var HEX = { blanc: '#f4f4f4', jaune: '#ffd60a', rouge: '#d62828', orange: '#ff8500', vert: '#2bb24c', bleu: '#1d6fe0' };
  var DEFAULT_SCHEME = { U: 'jaune', D: 'blanc', F: 'vert', B: 'bleu', R: 'orange', L: 'rouge' };
  var CYC = { R: 'B', B: 'L', L: 'F', F: 'R', U: 'U', D: 'D' };   // lettre tenue en main -> face réelle, par quart de tour du cube
  var INV = { B: 'R', R: 'F', F: 'L', L: 'B', U: 'U', D: 'D' };
  var DESC = {
    'R': 'Face de droite, vers le haut', "R'": 'Face de droite, vers le bas', 'R2': 'Face de droite, demi-tour',
    'L': 'Face de gauche, vers le bas', "L'": 'Face de gauche, vers le haut', 'L2': 'Face de gauche, demi-tour',
    'U': 'Face du haut, vers la gauche', "U'": 'Face du haut, vers la droite', 'U2': 'Face du haut, demi-tour',
    'D': 'Face du bas, vers la droite', "D'": 'Face du bas, vers la gauche', 'D2': 'Face du bas, demi-tour',
    'F': 'Face de devant, dans le sens des aiguilles d\'une montre', "F'": 'Face de devant, dans le sens inverse des aiguilles', 'F2': 'Face de devant, demi-tour',
    'B': 'Face de derrière : vue de devant, elle tourne dans le sens inverse des aiguilles', "B'": 'Face de derrière : vue de devant, elle tourne dans le sens des aiguilles', 'B2': 'Face de derrière, demi-tour'
  };
  var ROT = {
    1: { label: '↻', text: 'Tourne le cube entier d\'un quart de tour vers la gauche : la face de droite vient devant toi.' },
    2: { label: '↻↻', text: 'Fais faire un demi-tour au cube entier : la face de derrière vient devant toi.' },
    3: { label: '↺', text: 'Tourne le cube entier d\'un quart de tour vers la droite : la face de gauche vient devant toi.' }
  };

  var KEY = 'rubiks-coach-v1';
  var st = { str: Engine.SOLVED, scheme: DEFAULT_SCHEME, viewK: 0, active: false };
  try {
    var saved = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (saved && saved.str && Engine.parse(saved.str).ok && saved.scheme) st = saved;
  } catch (e) {}
  function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) {} }

  var cube = Cube.fromString(st.str);
  var c3d = null, demo = null, demoCube = null, guide = null, scanner = null, wake = null;

  function names(f) { return st.scheme[f]; }
  function hexMap(scheme) { var o = {}; for (var f in scheme) o[f] = HEX[scheme[f]]; return o; }
  function dot(f) { return '<i class="dot" style="background:' + HEX[st.scheme[f]] + '"></i>'; }
  function shown(move, k) {
    var f = move[0];
    for (var i = 0; i < k; i++) f = INV[f];
    return f + move.slice(1);
  }
  function inverseMove(m) { return m.length === 1 ? m + "'" : (m[1] === "'" ? m[0] : m); }

  /* ---------- Navigation ---------- */
  var current = 'home';
  function show(id) {
    if (current === 'scan' && id !== 'scan' && scanner) scanner.stop();
    if (current === 'play' && id !== 'play') endGuide(true);
    current = id;
    $$('.screen').forEach(function (s) { s.classList.toggle('active', s.id === id); });
    window.scrollTo(0, 0);
    if (id === 'home') refreshHome();
    if (id === 'play') refreshPlay();
    if (id === 'learn') initLearn();
    if (id === 'scan' || id === 'play') keepAwake(); else releaseAwake();
  }
  function keepAwake() {
    if (!navigator.wakeLock || wake) return;
    navigator.wakeLock.request('screen').then(function (w) {
      wake = w; w.addEventListener('release', function () { wake = null; });
    }).catch(function () {});
  }
  function releaseAwake() { if (wake) { wake.release().catch(function () {}); wake = null; } }
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible' && (current === 'scan' || current === 'play')) keepAwake();
    if (document.visibilityState === 'hidden' && scanner && current === 'scan') scanner.stop();
    if (document.visibilityState === 'visible' && current === 'scan' && scanner && !scanner.stream && scanner.faces.length < 6) scanner.start();
  });

  document.addEventListener('click', function (e) {
    var b = e.target.closest('[data-go]');
    if (!b) return;
    var go = b.getAttribute('data-go');
    if (go === 'scan') startScan(); else show(go);
  });

  function refreshHome() {
    $('#btn-resume').hidden = !(st.active && Engine.progress(cube) < 7);
  }
  $('#btn-resume').addEventListener('click', function () { show('play'); });

  /* ---------- Lecture caméra ---------- */
  function scanText(n) {
    var side = scanner && scanner.facing === 'user' ? 'à ta gauche' : 'à droite';
    var next = 'Fais pivoter le cube, jaune toujours en haut, pour amener face à la caméra la face qui était <b>' + side + '</b>.';
    return [
      'Tiens le cube par l\'arrière, centre <b>jaune en haut</b> et <b>blanc en bas</b>. Place une face dans le cadre, sans la cacher avec tes doigts.',
      next,
      'Encore une fois : ' + next.charAt(0).toLowerCase() + next.slice(1),
      'Une dernière fois, toujours dans le même sens.',
      'Montre maintenant le <b>dessus</b> : la face au centre jaune.',
      'Montre enfin le <b>dessous</b> : la face au centre blanc.'
    ][Math.min(n, 5)];
  }
  function buildStrip() {
    var h = '';
    for (var f = 0; f < 6; f++) {
      h += '<div class="mini" id="mini-' + f + '">';
      for (var i = 0; i < 9; i++) h += '<i></i>';
      h += '</div>';
    }
    $('#scan-strip').innerHTML = h;
  }
  function scanUI() {
    var n = scanner.faces.length;
    $('#scan-step').textContent = n < 6 ? 'Face ' + (n + 1) + ' sur 6' : 'Lecture terminée';
    $('#scan-instr').innerHTML = scanText(n);
    for (var f = 0; f < 6; f++) {
      var mini = $('#mini-' + f), cells = mini.children;
      mini.classList.toggle('current', f === n);
      for (var i = 0; i < 9; i++) {
        var c = scanner.faces[f] ? scanner.faces[f][i] : null;
        cells[i].style.background = c ? 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')' : '';
      }
    }
    $('#scan-undo').disabled = n === 0;
  }
  function startScan() {
    if (!scanner) {
      scanner = new Scanner({
        video: $('#cam'), overlay: $('#cam-overlay'), wrap: $('#cam-wrap'),
        onUpdate: function (u) { $('#scan-hint').textContent = u.hint; },
        onFace: function (i, face, done) { scanUI(); if (done) finishScan(); },
        onError: function (msg) { var el = $('#cam-error'); el.textContent = msg; el.hidden = false; }
      });
    }
    scanner.reset();
    $('#cam-error').hidden = true;
    $('#scan-hint').textContent = '';
    buildStrip();
    show('scan');
    scanUI();
    scanner.start();
  }
  $('#scan-capture').addEventListener('click', function () { if (scanner) scanner.capture(); });
  $('#scan-undo').addEventListener('click', function () { if (scanner) { scanner.undo(); scanUI(); } });
  $('#scan-switch').addEventListener('click', function () { if (scanner) scanner.switchCamera().then(scanUI); });
  $('#scan-manual').addEventListener('click', function () {
    openEdit(Engine.SOLVED, st.scheme, 'Peins les cases comme sur ton cube : choisis une couleur en bas, puis touche les cases. La face du milieu de la rangée est celle que tu tiens devant toi.');
  });
  function finishScan() {
    scanner.stop();
    var cl = Vision.classify(scanner.faces);
    var as = Vision.assemble(cl.groups, Engine.parse);
    var scheme = {};
    for (var i = 0; i < 6; i++) scheme[as.letter[i]] = cl.names[i];
    openEdit(as.str, scheme, null);
  }

  /* ---------- Vérification et correction ---------- */
  var ed = { arr: [], scheme: null, sel: 'U' };
  var NET = [null, 'U', null, null, 'L', 'F', 'R', 'B', null, 'D', null, null];
  var ERR_TEXT = {
    corner: 'Un coin a une combinaison de couleurs impossible.',
    dupcorner: 'Le même coin apparaît deux fois.',
    edge: 'Une arête a une combinaison de couleurs impossible.',
    dupedge: 'La même arête apparaît deux fois.',
    twist: 'Un coin semble tourné sur lui-même : une case de coin est sûrement mal lue.',
    flip: 'Une arête semble retournée : une case d\'arête est sûrement mal lue.',
    parity: 'Deux pièces semblent échangées : vérifie les cases, ou relis le cube.'
  };
  function openEdit(str, scheme, msg) {
    ed.arr = str.split(''); ed.scheme = scheme; ed.sel = 'U'; ed.msg = msg;
    var h = '';
    'URFDLB'.split('').forEach(function (f) {
      h += '<button data-c="' + f + '" style="background:' + HEX[scheme[f]] + '" aria-label="' + scheme[f] + '"></button>';
    });
    $('#palette').innerHTML = h;
    show('edit');
    renderEdit();
  }
  function renderEdit() {
    var res = Engine.parse(ed.arr.join(''));
    var bad = {};
    if (!res.ok) res.errors.forEach(function (e) { (e.facelets || []).forEach(function (i) { bad[i] = true; }); });
    var h = '';
    NET.forEach(function (f) {
      if (!f) { h += '<div class="face blank"></div>'; return; }
      var base = 'URFDLB'.indexOf(f) * 9;
      h += '<div class="face">';
      for (var i = 0; i < 9; i++) {
        var idx = base + i;
        h += '<b data-i="' + idx + '" class="' + (i === 4 ? 'center ' : '') + (bad[idx] ? 'err' : '') + '" style="background:' + HEX[ed.scheme[ed.arr[idx]]] + '"></b>';
      }
      h += '</div>';
    });
    $('#net').innerHTML = h;
    $$('#palette button').forEach(function (b) { b.classList.toggle('sel', b.getAttribute('data-c') === ed.sel); });
    var msgs = [];
    if (!res.ok) {
      res.errors.forEach(function (e) {
        var t = e.kind === 'count' ? 'Il y a ' + e.n + ' cases ' + ed.scheme[e.face] + ' au lieu de 9.' : (ERR_TEXT[e.kind] || e.msg);
        if (t && msgs.indexOf(t) < 0) msgs.push(t);
      });
    }
    $('#edit-errors').innerHTML = msgs.slice(0, 4).map(function (m) { return '<p>' + m + '</p>'; }).join('');
    $('#edit-msg').innerHTML = ed.msg || (res.ok
      ? 'Voici ce que j\'ai lu. Si une case est fausse, choisis la bonne couleur en bas puis touche la case.'
      : 'La lecture contient une erreur. Corrige les cases entourées en rouge, ou relis le cube.');
    $('#edit-ok').disabled = !res.ok;
  }
  $('#palette').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) return;
    ed.sel = b.getAttribute('data-c'); renderEdit();
  });
  $('#net').addEventListener('click', function (e) {
    var b = e.target.closest('b'); if (!b) return;
    var i = +b.getAttribute('data-i');
    if (i % 9 === 4) return; // les centres ne changent pas
    ed.arr[i] = ed.sel; ed.msg = null; renderEdit();
  });
  $('#edit-rescan').addEventListener('click', startScan);
  $('#edit-ok').addEventListener('click', function () {
    var str = ed.arr.join('');
    if (!Engine.parse(str).ok) return;
    st.str = str; st.scheme = ed.scheme; st.viewK = 0; st.active = true;
    cube = Cube.fromString(str); save();
    hintText = null;
    show('play');
  });

  /* ---------- Écran de jeu ---------- */
  var hintText = null;
  function ensureCube() {
    if (!c3d) c3d = new Cube3DLib.Cube3D($('#cube-main'), { size: window.innerHeight < 700 ? 46 : 54 });
  }
  function frontFace() { var f = 'F'; for (var i = 0; i < st.viewK; i++) f = CYC[f]; return f; }
  function refreshHold() {
    var f = frontFace();
    $('#hold').innerHTML = 'Tiens ton cube comme à l\'écran : ' + dot(f) + '<b>' + names(f) + '</b> devant toi, ' + dot('U') + '<b>' + names('U') + '</b> en haut.';
  }
  function refreshStages() {
    var p = Engine.progress(cube), h = '';
    for (var i = 0; i < 7; i++) h += '<i class="' + (i < p ? 'done' : (i === p ? 'cur' : '')) + '"></i>';
    $('#stages').innerHTML = h;
    $('#stage-label').innerHTML = p >= 7 ? '<b>Cube résolu</b>'
      : 'Étape ' + (p + 1) + ' sur 7 : <b>' + Engine.STAGES[p].title + '</b>';
    return p;
  }
  function refreshPlay() {
    ensureCube();
    c3d.setState(st.str, hexMap(st.scheme));
    c3d.setTurns(st.viewK);
    refreshHold();
    var p = refreshStages();
    var inGuide = !!guide;
    $('#panel-guide').hidden = !inGuide;
    $('#panel-done').hidden = inGuide || p < 7;
    $('#panel-free').hidden = inGuide || p >= 7;
    var hb = $('#hint-box');
    hb.hidden = !hintText; hb.innerHTML = hintText || '';
    if (inGuide) renderGuide();
  }
  $('#view-reset').addEventListener('click', function () { if (c3d) c3d.resetView(); });

  function applyMove(m) {
    cube.move(m);
    st.str = cube.asString();
    save();
    return c3d.animate(m, st.str);
  }
  function applyRot(d) {
    st.viewK = (st.viewK + d) % 4; save();
    return c3d.turn(d === 3 ? -1 : d).then(refreshHold);
  }

  /* Construit la suite d'actions du guidage à partir des étapes du moteur */
  function buildEntries(stages) {
    var k = st.viewK, entries = [];
    stages.forEach(function (sg) {
      sg.steps.forEach(function (s) {
        var items = [];
        if (s.k !== null && s.k !== undefined && s.k !== k) {
          items.push({ type: 'rot', d: (s.k - k + 4) % 4 });
          k = s.k;
        }
        s.moves.forEach(function (m) { items.push({ type: 'move', m: m, label: shown(m, k) }); });
        entries.push({
          stage: 'Étape ' + (sg.stage + 1) + ' sur 7 · ' + sg.title,
          title: s.title, detail: s.detail, items: items
        });
      });
    });
    return entries;
  }
  function startGuide(entries, kind, after) {
    entries = entries.filter(function (e) { return e.items.length; });
    if (!entries.length) return;
    guide = { entries: entries, e: 0, i: 0, kind: kind, after: after };
    hintText = null;
    refreshPlay();
  }
  function endGuide(silent) {
    if (!guide) return;
    var g = guide; guide = null;
    if (!silent) {
      if (g.after && g.finished) g.after();
      refreshPlay();
    }
  }
  function renderGuide() {
    var en = guide.entries[guide.e];
    $('#g-stage').textContent = en.stage;
    $('#g-title').textContent = en.title;
    $('#g-detail').textContent = en.detail;
    $('#g-moves').innerHTML = en.items.map(function (it, n) {
      var cls = n < guide.i ? 'past' : (n === guide.i ? 'now' : '');
      return '<span class="' + cls + '">' + (it.type === 'rot' ? ROT[it.d].label : it.label) + '</span>';
    }).join('');
    var it = en.items[guide.i];
    $('#g-next').innerHTML = it.type === 'rot'
      ? '<b>' + ROT[it.d].label + '</b>' + ROT[it.d].text
      : '<b>' + it.label + '</b>' + DESC[it.label] + '.';
    $('#g-prev').disabled = guide.e === 0 && guide.i === 0;
    var total = 0, donec = 0;
    guide.entries.forEach(function (x, n) {
      total += x.items.length;
      if (n < guide.e) donec += x.items.length; else if (n === guide.e) donec += guide.i;
    });
    $('#g-go').textContent = 'Suivant ▶  ' + (donec + 1) + '/' + total;
  }
  $('#g-go').addEventListener('click', function () {
    if (!guide || c3d.busy) return;
    var en = guide.entries[guide.e], it = en.items[guide.i];
    var p = it.type === 'rot' ? applyRot(it.d) : applyMove(it.m);
    guide.i++;
    if (guide.i >= en.items.length) { guide.e++; guide.i = 0; }
    var finished = guide.e >= guide.entries.length;
    if (!finished) renderGuide();
    p.then(function () {
      refreshStages();
      if (finished && guide) { guide.finished = true; endGuide(); }
    });
  });
  $('#g-prev').addEventListener('click', function () {
    if (!guide || c3d.busy) return;
    if (guide.i === 0) { if (guide.e === 0) return; guide.e--; guide.i = guide.entries[guide.e].items.length; }
    guide.i--;
    var it = guide.entries[guide.e].items[guide.i];
    var p = it.type === 'rot' ? applyRot((4 - it.d) % 4) : applyMove(inverseMove(it.m));
    renderGuide();
    p.then(refreshStages);
  });
  $('#g-stop').addEventListener('click', function () { endGuide(); });

  $('#btn-hint').addEventListener('click', function () {
    var stages = Engine.solveBeginner(cube, names);
    if (!stages.length) return;
    var sg = stages[0], s = sg.steps[0];
    hintText = '<b>Étape ' + (sg.stage + 1) + ' : ' + sg.title + '</b><p>' + s.title + '. ' + s.detail + '</p>';
    refreshPlay();
  });
  $('#btn-guide').addEventListener('click', function () {
    startGuide(buildEntries(Engine.solveBeginner(cube, names)), 'beginner');
  });
  $('#btn-rescan').addEventListener('click', startScan);

  /* Solution rapide : calculée dans un fil séparé */
  var worker = null, pending = {}, nextId = 1;
  function getWorker() {
    if (worker || typeof Worker === 'undefined') return worker;
    try {
      worker = new Worker('js/solver-worker.js');
      worker.onmessage = function (e) {
        if (e.data.cmd === 'solved' && pending[e.data.id]) { pending[e.data.id](e.data.moves); delete pending[e.data.id]; }
      };
      worker.onerror = function () { for (var id in pending) pending[id](null); pending = {}; worker = null; };
      worker.postMessage({ cmd: 'init' });
    } catch (err) { worker = null; }
    return worker;
  }
  function fastSolve(str) {
    return new Promise(function (resolve) {
      var w = getWorker();
      if (!w) { resolve(null); return; }
      var id = nextId++;
      pending[id] = resolve;
      w.postMessage({ cmd: 'solve', id: id, state: str });
    });
  }
  $('#btn-fast').addEventListener('click', function () {
    var b = $('#btn-fast');
    b.disabled = true; b.textContent = 'Calcul…';
    fastSolve(st.str).then(function (moves) {
      b.disabled = false; b.textContent = '⚡ Solution rapide';
      if (current !== 'play') return;
      if (!moves) { hintText = '<b>Solution rapide indisponible</b><p>Utilise le pas à pas.</p>'; refreshPlay(); return; }
      var k = st.viewK;
      startGuide([{
        stage: 'Solution rapide',
        title: moves.length + ' mouvements pour finir',
        detail: 'Suite calculée par l\'algorithme de Kociemba. Pratique pour terminer vite, mais ces mouvements ne se retiennent pas : pour apprendre, préfère le pas à pas.',
        items: moves.map(function (m) { return { type: 'move', m: m, label: shown(m, k) }; })
      }], 'fast');
    });
  });

  /* ---------- Entraînement ---------- */
  $('#train').addEventListener('click', function (e) {
    var b = e.target.closest('[data-level]'); if (!b) return;
    var n = +b.getAttribute('data-level');
    st.str = Engine.SOLVED; st.viewK = 0; st.active = true;
    cube = new Cube(); save();
    var moves = Engine.scramble(n);
    show('play');
    startGuide([{
      stage: 'Mélange',
      title: 'Défais ton cube : ' + n + ' mouvements',
      detail: 'Pars de ton cube résolu, tenu comme à l\'écran, et fais chaque mouvement en même temps que l\'appli.',
      items: moves.map(function (m) { return { type: 'move', m: m, label: m }; })
    }], 'scramble', function () {
      hintText = '<b>Cube mélangé, à toi de jouer</b><p>' + (n <= 6
        ? 'Astuce : pour revenir en arrière, refais les mêmes mouvements dans l\'ordre inverse, chacun dans l\'autre sens.'
        : 'Commence par la croix ' + names('D') + ' en bas. Demande un indice si tu bloques.') + '</p>';
    });
  });

  /* ---------- La méthode ---------- */
  var LESSONS = [
    { t: 'Lire les mouvements', p: 'Une lettre désigne une face : R droite, L gauche, U haut, D bas, F devant, B derrière. La lettre seule tourne la face d\'un quart de tour dans le sens des aiguilles d\'une montre, en regardant cette face. L\'apostrophe inverse le sens. Le 2 veut dire demi-tour.',
      moves: ['R', "R'", 'L', "L'", 'U', "U'", 'D', "D'", 'F', "F'", 'B', "B'"] },
    { t: '1. La croix du bas', p: 'Place les 4 arêtes blanches autour du centre blanc, en bas. Chaque arête doit aussi toucher le centre de son autre couleur. Aucune formule ici : on cherche, on essaie, on s\'habitue au cube.' },
    { t: '2. Les coins du bas', p: 'Amène un coin blanc en haut, juste au-dessus de sa place, devant à droite. Puis descends-le avec une des formules, selon le côté où regarde le sticker blanc.',
      f: [["R U R'", 'blanc vers la droite'], ["F' U' F", 'blanc vers toi'], ["R U2 R' U' R U R'", 'blanc vers le haut']] },
    { t: '3. La couronne du milieu', p: 'Cherche en haut une arête sans jaune. Tourne le dessus pour coller sa couleur de côté au centre identique. Elle doit ensuite descendre à droite ou à gauche.',
      f: [["U R U' R' U' F' U F", 'vers la droite'], ["U' L' U L U F U' F'", 'vers la gauche']] },
    { t: '4. La croix du haut', p: 'On veut une croix jaune sur le dessus, sans s\'occuper des coins. Répète la formule (1 à 3 fois) en tournant le dessus entre deux essais : le point devient un coude, puis une ligne, puis la croix.',
      f: [["F R U R' U' F'", 'formule de la croix']] },
    { t: '5. Les arêtes du haut à leur place', p: 'Tourne le dessus pour aligner le plus d\'arêtes possible avec les centres des côtés, puis échange celles qui restent.',
      f: [["R U R' U R U2 R'", 'échange d\'arêtes']] },
    { t: '6. Les coins du haut à leur place', p: 'Chaque coin doit rejoindre son angle, même mal tourné. La formule fait tourner 3 coins entre eux et laisse le coin devant à droite en place.',
      f: [["U R U' L' U R' U' L", 'rotation de 3 coins']] },
    { t: '7. Les coins du haut dans le bon sens', p: 'Répète la formule sur le coin devant à droite jusqu\'à ce que son jaune soit en haut. Puis tourne seulement le dessus pour amener le coin suivant et recommence. Le bas se défait pendant l\'opération et se refait au dernier coin.',
      f: [["R' D' R D R' D' R D", 'R\' D\' R D, deux fois']] }
  ];
  var learnReady = false, demoBusy = false;
  function demoReset() {
    demoCube = new Cube();
    demo.setState(demoCube.asString(), hexMap(st.scheme));
    $('#demo-label').textContent = 'Touche un mouvement pour le voir.';
  }
  function demoPlay(moves, i) {
    if (i >= moves.length) { demoBusy = false; return; }
    var m = moves[i];
    demoCube.move(m);
    $('#demo-label').textContent = m + ' : ' + DESC[m];
    demo.animate(m, demoCube.asString(), 420).then(function () {
      setTimeout(function () { demoPlay(moves, i + 1); }, 160);
    });
  }
  function initLearn() {
    if (!demo) demo = new Cube3DLib.Cube3D($('#cube-demo'), { size: 38 });
    demoReset();
    if (learnReady) return;
    learnReady = true;
    var h = '';
    LESSONS.forEach(function (l) {
      h += '<div class="card lesson"><h3>' + l.t + '</h3><p>' + l.p + '</p>';
      if (l.moves) {
        h += '<div class="moves">' + l.moves.map(function (m) { return '<button data-m="' + m + '">' + m + '</button>'; }).join('') + '</div>';
      }
      (l.f || []).forEach(function (f) {
        h += '<div class="formula"><code>' + f[0] + '<small>' + f[1] + '</small></code><button data-f="' + f[0] + '">▶ Voir</button></div>';
      });
      h += '</div>';
    });
    $('#lessons').innerHTML = h;
  }
  $('#lessons').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || demoBusy || demo.busy) return;
    if (b.hasAttribute('data-m')) { demoBusy = true; demoPlay([b.getAttribute('data-m')], 0); }
    if (b.hasAttribute('data-f')) {
      var alg = b.getAttribute('data-f');
      demoCube = new Cube(); demoCube.move(Engine.inverse(alg));
      demo.setState(demoCube.asString(), hexMap(st.scheme));
      demoBusy = true;
      setTimeout(function () { demoPlay(alg.split(' '), 0); }, 500);
    }
  });
  $('#demo-reset').addEventListener('click', function () { if (!demoBusy) demoReset(); });

  /* ---------- Hors ligne et installation ---------- */
  var standalone = window.navigator.standalone === true || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches);
  $('#install-tip').hidden = standalone;
  var statusEl = $('#offline-status');
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function () {
      return navigator.serviceWorker.ready;
    }).then(function () {
      statusEl.textContent = '✓ Prête à fonctionner hors ligne';
      statusEl.classList.add('ok');
    }).catch(function () {
      statusEl.textContent = 'Mode hors ligne indisponible dans ce navigateur.';
    });
    var reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (reloaded || !window.__hadController) return;
      reloaded = true; location.reload();
    });
    window.__hadController = !!navigator.serviceWorker.controller;
  } else {
    statusEl.textContent = 'Mode hors ligne indisponible dans ce navigateur.';
  }

  refreshHome();
  setTimeout(getWorker, 1200); // prépare la solution rapide en tâche de fond

  // accès pour les tests automatiques
  window.__app = { st: st, show: show, openEdit: openEdit, get cube() { return cube; }, get guide() { return guide; }, get scanner() { return scanner; }, finishScan: finishScan, startScan: startScan };
})();
