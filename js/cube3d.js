/* Cube 3D en CSS : 26 petits cubes, animation des faces, rotation au doigt.
   Repère : x vers la droite (R), y vers le haut (U), z vers soi (F). */
(function (root) {
  'use strict';

  // Position (x,y,z) + face -> indice du sticker dans la chaîne U R F D L B
  function faceletIndex(x, y, z, face) {
    switch (face) {
      case 'U': return (z + 1) * 3 + (x + 1);
      case 'R': return 9 + (1 - y) * 3 + (1 - z);
      case 'F': return 18 + (1 - y) * 3 + (x + 1);
      case 'D': return 27 + (1 - z) * 3 + (x + 1);
      case 'L': return 36 + (1 - y) * 3 + (z + 1);
      case 'B': return 45 + (1 - y) * 3 + (1 - x);
    }
  }
  var NORMAL = { U: [0, 1, 0], D: [0, -1, 0], R: [1, 0, 0], L: [-1, 0, 0], F: [0, 0, 1], B: [0, 0, -1] };
  function faceOfNormal(n) {
    for (var f in NORMAL) if (NORMAL[f][0] === n[0] && NORMAL[f][1] === n[1] && NORMAL[f][2] === n[2]) return f;
  }

  // Définition d'un mouvement : axe CSS, couche concernée, angle CSS (degrés) pour un quart de tour horaire
  var MOVE_DEF = {
    U: { axis: 'Y', coord: 1, layer: 1, deg: -90 },
    D: { axis: 'Y', coord: 1, layer: -1, deg: 90 },
    R: { axis: 'X', coord: 0, layer: 1, deg: 90 },
    L: { axis: 'X', coord: 0, layer: -1, deg: -90 },
    F: { axis: 'Z', coord: 2, layer: 1, deg: 90 },
    B: { axis: 'Z', coord: 2, layer: -1, deg: -90 }
  };
  function moveAngle(move) {
    var d = MOVE_DEF[move[0]];
    var mult = move.length === 1 ? 1 : (move[1] === '2' ? 2 : -1);
    return { def: d, deg: d.deg * mult };
  }

  /* Rotation CSS d'un vecteur du repère cube (y vers le haut) d'un angle multiple de 90°.
     Sert aux tests : vérifie que l'animation correspond au vrai mouvement. */
  function rotateVec(v, axis, deg) {
    var t = deg * Math.PI / 180, c = Math.round(Math.cos(t)), s = Math.round(Math.sin(t));
    var x = v[0], y = -v[1], z = v[2], nx = x, ny = y, nz = z; // passage en repère CSS (y vers le bas)
    if (axis === 'X') { ny = y * c - z * s; nz = y * s + z * c; }
    if (axis === 'Y') { nx = x * c + z * s; nz = -x * s + z * c; }
    if (axis === 'Z') { nx = x * c - y * s; ny = x * s + y * c; }
    return [nx, -ny === 0 ? 0 : -ny, nz];
  }
  /* Applique géométriquement un mouvement à une chaîne de 54 stickers */
  function applyGeometric(str, move) {
    var a = moveAngle(move), out = str.split('');
    for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) {
      var pos = [x, y, z];
      if (pos[a.def.coord] !== a.def.layer) continue;
      for (var f in NORMAL) {
        var n = NORMAL[f];
        if (pos[0] * n[0] + pos[1] * n[1] + pos[2] * n[2] !== 1) continue; // sticker extérieur seulement
        var p2 = rotateVec(pos, a.def.axis, a.deg), n2 = rotateVec(n, a.def.axis, a.deg);
        out[faceletIndex(p2[0], p2[1], p2[2], faceOfNormal(n2))] = str[faceletIndex(x, y, z, f)];
      }
    }
    return out.join('');
  }

  var FACE_TRANSFORM = {
    F: '', B: 'rotateY(180deg)', R: 'rotateY(90deg)', L: 'rotateY(-90deg)',
    U: 'rotateX(90deg)', D: 'rotateX(-90deg)'
  };

  function Cube3D(host, opts) {
    opts = opts || {};
    this.host = host;
    this.size = opts.size || 54;
    this.rx = opts.rx !== undefined ? opts.rx : -24;
    this.ry = opts.ry !== undefined ? opts.ry : -34;
    this.home = { rx: this.rx, ry: this.ry };
    this.turns = 0; // quarts de tour du cube entier autour de l'axe vertical
    this.colors = opts.colors || {};
    this.cubies = [];
    this.stickers = new Array(54);
    this.busy = false;
    this.build();
    this.bindDrag();
  }

  Cube3D.prototype.build = function () {
    var S = this.size, self = this;
    this.host.innerHTML = '';
    this.host.classList.add('cube-scene');
    var cube = document.createElement('div');
    cube.className = 'cube';
    this.host.appendChild(cube);
    this.cubeEl = cube;
    for (var x = -1; x <= 1; x++) for (var y = -1; y <= 1; y++) for (var z = -1; z <= 1; z++) {
      if (!x && !y && !z) continue;
      var el = document.createElement('div');
      el.className = 'cubie';
      el.style.width = el.style.height = S + 'px';
      el.style.marginLeft = el.style.marginTop = (-S / 2) + 'px';
      var base = 'translate3d(' + (x * S) + 'px,' + (-y * S) + 'px,' + (z * S) + 'px)';
      el.style.transform = base;
      var pos = [x, y, z];
      for (var f in FACE_TRANSFORM) {
        var face = document.createElement('div');
        face.className = 'cubie-face';
        face.style.transform = FACE_TRANSFORM[f] + ' translateZ(' + (S / 2) + 'px)';
        var n = NORMAL[f];
        if (pos[0] * n[0] + pos[1] * n[1] + pos[2] * n[2] === 1) {
          var st = document.createElement('div');
          st.className = 'sticker';
          face.appendChild(st);
          self.stickers[faceletIndex(x, y, z, f)] = st;
        }
        el.appendChild(face);
      }
      cube.appendChild(el);
      this.cubies.push({ el: el, pos: pos, base: base });
    }
    this.applyView();
  };

  Cube3D.prototype.applyView = function () {
    this.cubeEl.style.transform = 'rotateX(' + this.rx + 'deg) rotateY(' + (this.ry - 90 * this.turns) + 'deg)';
  };

  /* Tourne le cube entier de d quarts de tour (comme la face du haut), avec animation */
  Cube3D.prototype.turn = function (d) {
    var self = this;
    this.turns += d;
    this.cubeEl.classList.add('smooth');
    this.applyView();
    this.busy = true;
    return new Promise(function (resolve) {
      setTimeout(function () { self.cubeEl.classList.remove('smooth'); self.busy = false; resolve(); }, 470);
    });
  };
  Cube3D.prototype.setTurns = function (k) { this.turns = k; this.cubeEl.classList.remove('smooth'); this.applyView(); };

  Cube3D.prototype.resetView = function () {
    this.rx = this.home.rx; this.ry = this.home.ry; this.applyView();
  };

  Cube3D.prototype.bindDrag = function () {
    var self = this, start = null;
    this.host.addEventListener('pointerdown', function (e) {
      if (self.busy) return;
      start = { x: e.clientX, y: e.clientY, rx: self.rx, ry: self.ry };
      try { self.host.setPointerCapture(e.pointerId); } catch (err) {}
    });
    this.host.addEventListener('pointermove', function (e) {
      if (!start) return;
      self.ry = start.ry + (e.clientX - start.x) * 0.6;
      self.rx = Math.max(-80, Math.min(80, start.rx - (e.clientY - start.y) * 0.6));
      self.applyView();
    });
    var end = function () { start = null; };
    this.host.addEventListener('pointerup', end);
    this.host.addEventListener('pointercancel', end);
  };

  /* Affiche un état (chaîne de 54 lettres) avec les couleurs {U:'#..', R:...} */
  Cube3D.prototype.setState = function (str, colors) {
    if (colors) this.colors = colors;
    this.state = str;
    for (var i = 0; i < 54; i++) {
      if (this.stickers[i]) this.stickers[i].style.background = this.colors[str[i]] || '#555';
    }
  };

  /* Anime un mouvement puis affiche l'état final. Retourne une promesse. */
  Cube3D.prototype.animate = function (move, nextState, ms) {
    var self = this, a = moveAngle(move);
    ms = ms || (Math.abs(a.deg) > 90 ? 520 : 360);
    var layer = this.cubies.filter(function (c) { return c.pos[a.def.coord] === a.def.layer; });
    this.busy = true;
    return new Promise(function (resolve) {
      var t0 = null;
      function frame(t) {
        if (t0 === null) t0 = t;
        var k = Math.min(1, (t - t0) / ms);
        var e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
        var rot = 'rotate' + a.def.axis + '(' + (a.deg * e) + 'deg) ';
        layer.forEach(function (c) { c.el.style.transform = rot + c.base; });
        if (k < 1) { requestAnimationFrame(frame); return; }
        layer.forEach(function (c) { c.el.style.transform = c.base; });
        self.setState(nextState);
        self.busy = false;
        resolve();
      }
      if (ms <= 0 || typeof requestAnimationFrame === 'undefined') {
        self.setState(nextState); self.busy = false; resolve(); return;
      }
      requestAnimationFrame(frame);
    });
  };

  var api = { Cube3D: Cube3D, applyGeometric: applyGeometric, faceletIndex: faceletIndex };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Cube3DLib = api;
})(typeof self !== 'undefined' ? self : this);
