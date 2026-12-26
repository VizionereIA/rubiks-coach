/* Solution rapide (algorithme de Kociemba, bibliothèque cubejs) calculée hors du fil principal */
importScripts('cube.js', 'solve.js');
var ready = false;
function init() { if (!ready) { Cube.initSolver(); ready = true; } }
self.onmessage = function (e) {
  var m = e.data;
  if (m.cmd === 'init') { init(); self.postMessage({ cmd: 'ready' }); return; }
  if (m.cmd === 'solve') {
    init();
    var c = Cube.fromString(m.state), sol = null;
    if (c.isSolved()) sol = '';
    else {
      // d'abord une recherche courte, pour rendre la solution la plus brève aux mélanges faciles
      for (var d = 1; d <= 10 && sol === null; d++) {
        try { var s = c.solveUpright(d); if (s) sol = s.trim(); } catch (err) {}
      }
      if (sol === null) sol = c.solveUpright(22).trim();
    }
    self.postMessage({ cmd: 'solved', id: m.id, moves: sol ? sol.split(/\s+/) : [] });
  }
};
