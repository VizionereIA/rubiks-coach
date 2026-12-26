/* Classement des couleurs lues par la caméra.
   Principe : les 6 centres servent de référence (ils sont tous différents),
   puis chaque sticker est rattaché à un centre, avec 9 stickers par couleur. */
(function (root) {
  'use strict';

  function rgb2lab(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    function lin(u) { return u > 0.04045 ? Math.pow((u + 0.055) / 1.055, 2.4) : u / 12.92; }
    r = lin(r); g = lin(g); b = lin(b);
    var x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
    var y = (r * 0.2126 + g * 0.7152 + b * 0.0722);
    var z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
    function f(t) { return t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116; }
    x = f(x); y = f(y); z = f(z);
    return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
  }
  function rgb2hsv(c) {
    var r = c[0] / 255, g = c[1] / 255, b = c[2] / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn, h = 0;
    if (d > 0) {
      if (mx === r) h = ((g - b) / d) % 6;
      else if (mx === g) h = (b - r) / d + 2;
      else h = (r - g) / d + 4;
      h *= 60; if (h < 0) h += 360;
    }
    return [h, mx ? d / mx : 0, mx];
  }
  function dist(a, b) {
    var dl = (a[0] - b[0]) * 0.55, da = a[1] - b[1], db = a[2] - b[2];
    return Math.sqrt(dl * dl + da * da + db * db);
  }

  /* Affectation de coût minimal (algorithme hongrois), matrice carrée */
  function hungarian(cost) {
    var n = cost.length, u = new Array(n + 1).fill(0), v = new Array(n + 1).fill(0);
    var p = new Array(n + 1).fill(0), way = new Array(n + 1).fill(0), i, j;
    for (i = 1; i <= n; i++) {
      p[0] = i;
      var j0 = 0, minv = new Array(n + 1).fill(Infinity), used = new Array(n + 1).fill(false);
      do {
        used[j0] = true;
        var i0 = p[j0], delta = Infinity, j1 = 0;
        for (j = 1; j <= n; j++) {
          if (used[j]) continue;
          var cur = cost[i0 - 1][j - 1] - u[i0] - v[j];
          if (cur < minv[j]) { minv[j] = cur; way[j] = j0; }
          if (minv[j] < delta) { delta = minv[j]; j1 = j; }
        }
        for (j = 0; j <= n; j++) {
          if (used[j]) { u[p[j]] += delta; v[j] -= delta; }
          else minv[j] -= delta;
        }
        j0 = j1;
      } while (p[j0] !== 0);
      do { var j2 = way[j0]; p[j0] = p[j2]; j0 = j2; } while (j0);
    }
    var res = new Array(n);
    for (j = 1; j <= n; j++) res[p[j] - 1] = j - 1;
    return res;
  }

  var NAMES = ['rouge', 'orange', 'jaune', 'vert', 'bleu'];

  /* faces : 6 faces dans l'ordre de lecture, 9 couleurs [r,g,b] chacune.
     Retour : { groups:[6][9] numéro de la face dont le centre a la même couleur,
                names:[6] nom de couleur du centre de chaque face lue } */
  function classify(faces) {
    var labs = faces.map(function (f) { return f.map(rgb2lab); });
    var centers = labs.map(function (f) { return f[4]; });
    var items = [];
    for (var f = 0; f < 6; f++) for (var i = 0; i < 9; i++) if (i !== 4) items.push({ f: f, i: i, lab: labs[f][i] });
    var cost = items.map(function (it) {
      var row = [];
      for (var c = 0; c < 6; c++) {
        var d = dist(it.lab, centers[c]);
        for (var k = 0; k < 8; k++) row.push(d);
      }
      return row;
    });
    var assign = hungarian(cost);
    // Affinage : on recalcule la couleur moyenne de chaque groupe (9 stickers) et on réaffecte
    for (var pass = 0; pass < 3; pass++) {
      var sum = centers.map(function (c) { return [c[0], c[1], c[2], 1]; });
      items.forEach(function (it, n) {
        var g = Math.floor(assign[n] / 8);
        sum[g][0] += it.lab[0]; sum[g][1] += it.lab[1]; sum[g][2] += it.lab[2]; sum[g][3]++;
      });
      var means = sum.map(function (s) { return [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
      cost = items.map(function (it) {
        var row = [];
        for (var c = 0; c < 6; c++) {
          var d = dist(it.lab, means[c]);
          for (var k = 0; k < 8; k++) row.push(d);
        }
        return row;
      });
      assign = hungarian(cost);
    }
    var groups = faces.map(function (_, fi) { var a = new Array(9); a[4] = fi; return a; });
    items.forEach(function (it, n) { groups[it.f][it.i] = Math.floor(assign[n] / 8); });

    // Nom des 6 couleurs : le blanc est le centre le moins saturé, les autres sont triés par teinte
    var hsv = faces.map(function (fc) { return rgb2hsv(fc[4]); });
    var white = 0;
    for (var w = 1; w < 6; w++) if (hsv[w][1] < hsv[white][1]) white = w;
    var rest = [];
    for (w = 0; w < 6; w++) if (w !== white) rest.push({ f: w, h: (hsv[w][0] + 45) % 360 });
    rest.sort(function (a, b) { return a.h - b.h; });
    var names = new Array(6);
    names[white] = 'blanc';
    rest.forEach(function (r, k) { names[r.f] = NAMES[k]; });
    return { groups: groups, names: names };
  }

  function rot(face, k) { // rotation horaire de k quarts de tour d'une face 3x3
    var a = face.slice();
    for (var n = 0; n < k; n++) {
      a = [a[6], a[3], a[0], a[7], a[4], a[1], a[8], a[5], a[2]];
    }
    return a;
  }

  /* Assemble les 6 faces lues en une chaîne U R F D L B.
     Essaie les variantes de manipulation (sens de rotation, dessus/dessous) et garde la première valide. */
  function assemble(groups, parse) {
    var tried = [];
    var dirs = [[0, 1, 2, 3], [0, 3, 2, 1]];   // lecture : devant, droite, arrière, gauche (ou sens inverse)
    var tops = [[4, 5], [5, 4]];
    for (var t = 0; t < 2; t++) for (var d = 0; d < 2; d++) for (var ru = 0; ru < 4; ru++) for (var rd = 0; rd < 4; rd++) {
      var side = dirs[d], top = tops[t];
      // face lue -> lettre
      var letter = {};
      letter[side[0]] = 'F'; letter[side[1]] = 'R'; letter[side[2]] = 'B'; letter[side[3]] = 'L';
      letter[top[0]] = 'U'; letter[top[1]] = 'D';
      var byLetter = {
        F: groups[side[0]], R: groups[side[1]], B: groups[side[2]], L: groups[side[3]],
        U: rot(groups[top[0]], ru), D: rot(groups[top[1]], rd)
      };
      var str = 'URFDLB'.split('').map(function (L) {
        return byLetter[L].map(function (g) { return letter[g]; }).join('');
      }).join('');
      var res = parse(str);
      var cand = { str: str, letter: letter, res: res, variant: t * 32 + d * 16 + ru * 4 + rd };
      if (res.ok) return cand;
      tried.push(cand);
    }
    return tried[0]; // rien de valide : on rend la lecture telle quelle pour correction manuelle
  }

  var api = { rgb2lab: rgb2lab, rgb2hsv: rgb2hsv, hungarian: hungarian, classify: classify, assemble: assemble, rot: rot };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Vision = api;
})(typeof self !== 'undefined' ? self : this);
