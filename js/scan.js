/* Lecture en direct des 6 faces par la caméra.
   La caméra tourne en continu : dès que la face est stable dans le cadre, elle est lue automatiquement. */
(function (root) {
  'use strict';

  var GUIDE = 0.66;        // part du cadre occupée par le carré de visée
  var N = 96;              // taille de l'image analysée
  var NEED = 7;            // lectures stables consécutives avant capture (environ 0,9 s)
  var PERIOD = 125;        // ms entre deux lectures

  function d3(a, b) {
    var x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2];
    return Math.sqrt(x * x + y * y + z * z);
  }

  function Scanner(opts) {
    this.video = opts.video;
    this.overlay = opts.overlay;
    this.wrap = opts.wrap;
    this.onUpdate = opts.onUpdate || function () {};
    this.onFace = opts.onFace || function () {};
    this.onError = opts.onError || function () {};
    this.facing = 'environment';
    this.faces = [];
    this.work = document.createElement('canvas');
    this.work.width = this.work.height = N;
    this.wctx = this.work.getContext('2d', { willReadFrequently: true });
    this.history = [];
    this.stable = 0;
    this.armed = true;
    this.timer = null;
    this.last = null;
  }

  Scanner.prototype.start = function () {
    var self = this;
    this.stopStream();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.onError('Caméra indisponible dans ce navigateur.');
      return Promise.resolve(false);
    }
    return navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: { ideal: this.facing }, width: { ideal: 1280 }, height: { ideal: 720 } }
    }).then(function (stream) {
      self.stream = stream;
      self.video.srcObject = stream;
      self.wrap.classList.toggle('mirror', self.facing === 'user');
      var p = self.video.play();
      if (p && p.catch) p.catch(function () {});
      clearInterval(self.timer);
      self.timer = setInterval(function () { self.tick(); }, PERIOD);
      return true;
    }).catch(function (err) {
      var msg = 'Impossible d\'ouvrir la caméra.';
      if (err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')) {
        msg = 'Accès à la caméra refusé. Autorise la caméra pour cette appli dans les réglages, puis reviens.';
      } else if (err && err.name === 'NotFoundError') {
        msg = 'Aucune caméra trouvée sur cet appareil.';
      }
      self.onError(msg);
      return false;
    });
  };

  Scanner.prototype.stopStream = function () {
    clearInterval(this.timer); this.timer = null;
    if (this.stream) { this.stream.getTracks().forEach(function (t) { t.stop(); }); this.stream = null; }
    if (this.video) this.video.srcObject = null;
  };
  Scanner.prototype.stop = function () { this.stopStream(); };

  Scanner.prototype.reset = function () {
    this.faces = []; this.history = []; this.stable = 0; this.armed = true;
  };
  Scanner.prototype.undo = function () {
    if (this.faces.length) this.faces.pop();
    this.history = []; this.stable = 0; this.armed = true;
  };
  Scanner.prototype.switchCamera = function () {
    this.facing = this.facing === 'environment' ? 'user' : 'environment';
    return this.start();
  };

  /* Lit les 9 cases dans le carré de visée. Retour : {cells:[9][r,g,b], spread:[9]} ou null */
  Scanner.prototype.read = function () {
    var v = this.video;
    if (!v.videoWidth || v.readyState < 2) return null;
    var cw = this.wrap.clientWidth, ch = this.wrap.clientHeight;
    var scale = Math.max(cw / v.videoWidth, ch / v.videoHeight);       // object-fit: cover
    var side = Math.min(cw, ch) * GUIDE / scale;
    var sx = (v.videoWidth - side) / 2, sy = (v.videoHeight - side) / 2;
    this.wctx.drawImage(v, sx, sy, side, side, 0, 0, N, N);
    var data = this.wctx.getImageData(0, 0, N, N).data;
    var cell = N / 3, m = Math.round(cell * 0.28), cells = [], spread = [];
    for (var r = 0; r < 3; r++) for (var c = 0; c < 3; c++) {
      var px = [];
      for (var y = Math.round(r * cell) + m; y < Math.round((r + 1) * cell) - m; y++) {
        for (var x = Math.round(c * cell) + m; x < Math.round((c + 1) * cell) - m; x++) {
          var i = (y * N + x) * 4;
          px.push([data[i], data[i + 1], data[i + 2], data[i] + data[i + 1] + data[i + 2]]);
        }
      }
      // moyenne sans les pixels les plus clairs (reflets) ni les plus sombres
      px.sort(function (a, b) { return a[3] - b[3]; });
      var lo = Math.floor(px.length * 0.15), hi = Math.ceil(px.length * 0.85), s = [0, 0, 0], n = 0;
      for (var k = lo; k < hi; k++) { s[0] += px[k][0]; s[1] += px[k][1]; s[2] += px[k][2]; n++; }
      var mean = [s[0] / n, s[1] / n, s[2] / n], dev = 0;
      for (k = lo; k < hi; k++) dev += d3(px[k], mean);
      cells.push(mean); spread.push(dev / n);
    }
    return { cells: cells, spread: spread };
  };

  Scanner.prototype.tick = function () {
    if (this.faces.length >= 6) return;
    var r = this.read();
    if (!r) return;
    var moved = this.last ? Math.max.apply(null, r.cells.map(function (c, i) { return d3(c, this.last.cells[i]); }, this)) : 999;
    this.last = r;
    var uniform = Math.max.apply(null, r.spread) < 26;
    var bright = r.cells.every(function (c) { return Math.max(c[0], c[1], c[2]) > 45; });
    var center = r.cells[4];
    var isNew = this.faces.every(function (f) { return d3(f[4], center) > 38; });
    var still = moved < 16;

    if (!this.armed) {
      // après une capture, on attend que le cube ait bougé
      if (moved > 40 || isNew) this.armed = true;
    }
    var ok = this.armed && uniform && bright && isNew && still;
    if (ok) { this.stable++; this.history.push(r.cells); if (this.history.length > 5) this.history.shift(); }
    else { this.stable = 0; this.history = []; }

    var hint = '';
    if (!bright) hint = 'Trop sombre : rapproche-toi d\'une lumière.';
    else if (!uniform) hint = 'Remplis le cadre avec la face, bien à plat.';
    else if (!isNew) hint = 'Face déjà lue : montre la suivante, ou touche Capturer.';
    else if (!still) hint = 'Ne bouge plus…';
    else hint = 'Lecture en cours…';

    this.draw(r, uniform && bright && isNew, this.stable / NEED);
    this.onUpdate({ hint: hint, progress: Math.min(1, this.stable / NEED) });
    if (this.stable >= NEED) this.capture();
  };

  /* Capture manuelle (bouton) ou automatique */
  Scanner.prototype.capture = function () {
    if (this.faces.length >= 6) return;
    var src = this.history.length ? this.history : (this.last ? [this.last.cells] : null);
    if (!src) return;
    var face = [];
    for (var i = 0; i < 9; i++) {
      var s = [0, 0, 0];
      src.forEach(function (h) { s[0] += h[i][0]; s[1] += h[i][1]; s[2] += h[i][2]; });
      face.push([s[0] / src.length, s[1] / src.length, s[2] / src.length]);
    }
    this.faces.push(face);
    this.stable = 0; this.history = []; this.armed = false;
    this.wrap.classList.add('flash');
    var w = this.wrap;
    setTimeout(function () { w.classList.remove('flash'); }, 260);
    this.onFace(this.faces.length - 1, face, this.faces.length >= 6);
  };

  Scanner.prototype.draw = function (r, good, progress) {
    var cv = this.overlay, cw = this.wrap.clientWidth, ch = this.wrap.clientHeight;
    var dpr = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(cw * dpr) || cv.height !== Math.round(ch * dpr)) {
      cv.width = Math.round(cw * dpr); cv.height = Math.round(ch * dpr);
    }
    var g = cv.getContext('2d');
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    var side = Math.min(cw, ch) * GUIDE, x0 = (cw - side) / 2, y0 = (ch - side) / 2, cell = side / 3;
    // voile autour du cadre
    g.fillStyle = 'rgba(8,12,22,0.55)';
    g.fillRect(0, 0, cw, y0); g.fillRect(0, y0 + side, cw, ch - y0 - side);
    g.fillRect(0, y0, x0, side); g.fillRect(x0 + side, y0, cw - x0 - side, side);
    g.lineWidth = 3;
    g.strokeStyle = good ? '#4ade80' : 'rgba(255,255,255,0.9)';
    g.strokeRect(x0, y0, side, side);
    g.lineWidth = 1; g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.beginPath();
    for (var i = 1; i < 3; i++) {
      g.moveTo(x0 + i * cell, y0); g.lineTo(x0 + i * cell, y0 + side);
      g.moveTo(x0, y0 + i * cell); g.lineTo(x0 + side, y0 + i * cell);
    }
    g.stroke();
    // pastilles : la couleur lue en direct dans chaque case
    for (var k = 0; k < 9; k++) {
      var cx = x0 + (k % 3 + 0.5) * cell, cy = y0 + (Math.floor(k / 3) + 0.5) * cell, c = r.cells[k];
      g.beginPath(); g.arc(cx, cy, cell * 0.17, 0, Math.PI * 2);
      g.fillStyle = 'rgb(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ')';
      g.fill();
      g.lineWidth = 2; g.strokeStyle = r.spread[k] < 26 ? '#ffffff' : '#f87171';
      g.stroke();
    }
    if (progress > 0) {
      g.lineWidth = 6; g.strokeStyle = '#4ade80';
      g.beginPath(); g.moveTo(x0, y0 + side + 10); g.lineTo(x0 + side * Math.min(1, progress), y0 + side + 10); g.stroke();
    }
  };

  root.Scanner = Scanner;
})(typeof self !== 'undefined' ? self : this);
