/*
 * fMRI hero: the real FreeSurfer fsaverage5 cortex with the Yeo et al. (2011)
 * 7-network parcellation, animated with SIMULATED resting-state BOLD dynamics.
 * Plain WebGL 1, no dependencies, works from file:// (data come from brain-data.js).
 */
(function () {
  'use strict';

  var D = window.BRAIN_DATA;
  var hero = document.querySelector('.hero');
  var canvas = document.getElementById('brain');
  if (!hero || !canvas || !D) return;

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var gl = null;
  try {
    gl = canvas.getContext('webgl', { antialias: true, alpha: true, premultipliedAlpha: true }) ||
         canvas.getContext('experimental-webgl', { antialias: true, alpha: true });
  } catch (e) { gl = null; }
  if (!gl) { hero.classList.add('no-webgl'); return; }
  hero.classList.add('webgl');

  /* ------------------------------------------------------------------ data */
  function b64(s, T) {
    var bin = atob(s), n = bin.length, u = new Uint8Array(n);
    for (var i = 0; i < n; i++) u[i] = bin.charCodeAt(i);
    return new T(u.buffer);
  }
  var NV = D.nV, NF = D.nF, R_MM = D.radiusMM, CEN = D.centre;
  var idx = b64(D.idx, Uint16Array);
  var sulcQ = b64(D.sulc, Uint8Array);
  var lab = b64(D.lab, Uint8Array);

  // FreeSurfer RAS (x right, y anterior, z superior) -> GL (x, z, -y)
  function toGL(q) {
    var o = new Float32Array(NV * 3), s = 1 / 32767;
    for (var i = 0; i < NV; i++) {
      o[3 * i] = q[3 * i] * s; o[3 * i + 1] = q[3 * i + 2] * s; o[3 * i + 2] = -q[3 * i + 1] * s;
    }
    return o;
  }
  var P = toGL(b64(D.pos, Int16Array));
  var PI = toGL(b64(D.inf, Int16Array));

  function normals(p) {
    var n = new Float32Array(NV * 3), f, a, b, c;
    for (f = 0; f < NF; f++) {
      a = idx[3 * f] * 3; b = idx[3 * f + 1] * 3; c = idx[3 * f + 2] * 3;
      var ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2];
      var vx = p[c] - p[a], vy = p[c + 1] - p[a + 1], vz = p[c + 2] - p[a + 2];
      var nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      n[a] += nx; n[a + 1] += ny; n[a + 2] += nz;
      n[b] += nx; n[b + 1] += ny; n[b + 2] += nz;
      n[c] += nx; n[c + 1] += ny; n[c + 2] += nz;
    }
    var dotSum = 0;
    for (var i = 0; i < NV; i++) {
      var x = n[3 * i], y = n[3 * i + 1], z = n[3 * i + 2], l = Math.sqrt(x * x + y * y + z * z) || 1;
      n[3 * i] = x / l; n[3 * i + 1] = y / l; n[3 * i + 2] = z / l;
      dotSum += n[3 * i] * p[3 * i] + n[3 * i + 1] * p[3 * i + 1] + n[3 * i + 2] * p[3 * i + 2];
    }
    if (dotSum < 0) { for (var j = 0; j < n.length; j++) n[j] = -n[j]; normals.flipped = true; } // point outward
    return n;
  }
  var NP = normals(P);
  var WINDING_CW = !!normals.flipped; // FreeSurfer winding vs. GL's CCW front faces
  var NI = normals(PI);

  // vertex adjacency (CSR, duplicates are harmless for smoothing)
  var deg = new Uint32Array(NV + 1);
  for (var f = 0; f < NF; f++) for (var c = 0; c < 3; c++) deg[idx[3 * f + c] + 1] += 2;
  for (var v = 0; v < NV; v++) deg[v + 1] += deg[v];
  var nbr = new Uint32Array(deg[NV]), fill = deg.slice(0, NV);
  for (f = 0; f < NF; f++) {
    var A = idx[3 * f], B = idx[3 * f + 1], C = idx[3 * f + 2];
    nbr[fill[A]++] = B; nbr[fill[A]++] = C;
    nbr[fill[B]++] = A; nbr[fill[B]++] = C;
    nbr[fill[C]++] = A; nbr[fill[C]++] = B;
  }
  function smooth(arr, iters) {
    var tmp = new Float32Array(NV);
    for (var it = 0; it < iters; it++) {
      for (var i = 0; i < NV; i++) {
        var s = 0, a0 = deg[i], a1 = deg[i + 1];
        for (var j = a0; j < a1; j++) s += arr[nbr[j]];
        tmp[i] = 0.5 * arr[i] + 0.5 * s / (a1 - a0);
      }
      arr.set(tmp);
    }
    return arr;
  }
  function rng(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }
  function noiseField(seed, iters) {
    var r = rng(seed), a = new Float32Array(NV);
    for (var i = 0; i < NV; i++) a[i] = r();
    smooth(a, iters);
    var lo = Infinity, hi = -Infinity;
    for (i = 0; i < NV; i++) { if (a[i] < lo) lo = a[i]; if (a[i] > hi) hi = a[i]; }
    for (i = 0; i < NV; i++) a[i] = (a[i] - lo) / (hi - lo);
    return a;
  }

  // soft network membership (labels 1..7; 0 = medial wall)
  var M = [null];
  for (var k = 1; k <= 7; k++) {
    var m = new Float32Array(NV);
    for (v = 0; v < NV; v++) m[v] = lab[v] === k ? 1 : 0;
    M.push(smooth(m, 4));
  }
  var N1 = noiseField(7, 22);   // spatial amplitude heterogeneity
  var N2 = noiseField(42, 30);  // local lag -> propagating waves

  /* ------------------------------------------------ TMS target (illustrative) */
  // Illustrative left lateral parietal (angular gyrus) site, MNI about (-47, -68, 36), on a nearby gyral
  // crown. Halil's 2021 rTMS study (Neurobiol Learn Mem) stimulated the left lateral parietal cortex at 20 Hz;
  // the exact coordinate here is a common angular-gyrus choice, not taken from that paper.
  var TMS = (function () {
    var tx = (-47 - CEN[0]) / R_MM, ty = (36 - CEN[2]) / R_MM, tz = -(-68 - CEN[1]) / R_MM;
    var half = NV / 2, best = -1, bd = Infinity, i;
    for (i = 0; i < half; i++) {
      var dx = P[3 * i] - tx, dy = P[3 * i + 1] - ty, dz = P[3 * i + 2] - tz, d = dx * dx + dy * dy + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    var lim = Math.pow(6 / R_MM, 2);
    for (i = 0; i < half; i++) {
      var ex = P[3 * i] - tx, ey = P[3 * i + 1] - ty, ez = P[3 * i + 2] - tz;
      if (ex * ex + ey * ey + ez * ez < lim && sulcQ[i] < sulcQ[best]) best = i;
    }
    // geodesic distance along the cortex from the stimulated vertex (Dijkstra on the mesh graph, pial edges)
    var dist = new Float32Array(NV), done = new Uint8Array(NV), hv = [], hk = [];
    function sw(a, b) { var t = hv[a]; hv[a] = hv[b]; hv[b] = t; t = hk[a]; hk[a] = hk[b]; hk[b] = t; }
    function push(v, d) {
      hv.push(v); hk.push(d);
      for (var k = hv.length - 1; k > 0;) { var q = (k - 1) >> 1; if (hk[q] <= hk[k]) break; sw(k, q); k = q; }
    }
    function pop() {
      var v = hv[0], lv = hv.pop(), ld = hk.pop();
      if (hv.length) {
        hv[0] = lv; hk[0] = ld;
        for (var k = 0; ;) {
          var l = 2 * k + 1, r = l + 1, m = k;
          if (l < hv.length && hk[l] < hk[m]) m = l;
          if (r < hv.length && hk[r] < hk[m]) m = r;
          if (m === k) break; sw(k, m); k = m;
        }
      }
      return v;
    }
    function geodesic(src) {
      dist.fill(1000); done.fill(0); hv.length = 0; hk.length = 0;
      dist[src] = 0; push(src, 0);
      while (hv.length) {
        var v = pop();
        if (done[v]) continue; done[v] = 1;
        for (var j = deg[v]; j < deg[v + 1]; j++) {
          var w = nbr[j]; if (done[w]) continue;
          var ax = P[3 * w] - P[3 * v], ay = P[3 * w + 1] - P[3 * v + 1], az = P[3 * w + 2] - P[3 * v + 2];
          var nd = dist[v] + Math.sqrt(ax * ax + ay * ay + az * az);
          if (nd < dist[w]) { dist[w] = nd; push(w, nd); }
        }
      }
    }
    // coil pose over a vertex: the "scalp normal" is the radial direction through it; the coil plane sits
    // just above the outermost cortex along that line (computed for the pial and the inflated surface)
    function pose(Q, v) {
      var px = Q[3 * v], py = Q[3 * v + 1], pz = Q[3 * v + 2], l = Math.sqrt(px * px + py * py + pz * pz);
      var ux = px / l, uy = py / l, uz = pz / l, smax = l, r2 = Math.pow(22 / R_MM, 2);
      for (var i = 0; i < NV; i++) {
        var s = Q[3 * i] * ux + Q[3 * i + 1] * uy + Q[3 * i + 2] * uz;
        if (s <= smax) continue;
        var qx = Q[3 * i] - s * ux, qy = Q[3 * i + 1] - s * uy, qz = Q[3 * i + 2] - s * uz;
        if (qx * qx + qy * qy + qz * qz < r2) smax = s;
      }
      return { u: [ux, uy, uz], h: smax };
    }
    var cache = {};
    function poseFor(v) { return cache[v] || (cache[v] = { pial: pose(P, v), inf: pose(PI, v) }); }
    function mniOf(v) { return [Math.round(P[3 * v] * R_MM + CEN[0]), Math.round(-P[3 * v + 2] * R_MM + CEN[1]), Math.round(P[3 * v + 1] * R_MM + CEN[2])]; }
    geodesic(best);
    return { home: best, v: best, distFrom: best, dist: dist, geodesic: geodesic, poseFor: poseFor, mniOf: mniOf };
  })();

  var NET = [
    null,
    { name: 'Visual', short: 'VIS' },
    { name: 'Somatomotor', short: 'SMN' },
    { name: 'Dorsal attention', short: 'DAN' },
    { name: 'Salience / ventral attention', short: 'SAL' },
    { name: 'Limbic', short: 'LIM' },
    { name: 'Frontoparietal control', short: 'FPN' },
    { name: 'Default mode', short: 'DMN' }
  ];
  for (k = 1; k <= 7; k++) NET[k].rgb = D.netColors[k];
  var ANTI = { 7: [3, 4], 3: [7], 4: [7], 6: [], 2: [], 1: [], 5: [] };
  var ORDER = [7, 6, 3, 4, 7, 2, 1, 5];
  var DWELL = 9;

  // per-network oscillators (slow, incommensurate; "BOLD-like")
  var rp = rng(2011);
  var UF = new Float32Array(21), UP = new Float32Array(21), UA = new Float32Array(21);
  for (k = 0; k < 7; k++) {
    var amps = [0.55, 0.30, 0.15];
    for (var j = 0; j < 3; j++) {
      UF[3 * k + j] = (0.32 + 0.55 * rp()) * (1 + 0.6 * j);
      UP[3 * k + j] = rp() * 6.283;
      UA[3 * k + j] = amps[j];
    }
  }
  var UW = new Float32Array(7), UB = new Float32Array(7), focusW = new Float32Array(8);

  /* --------------------------------------------------------------- shaders */
  var COMMON = [
    'attribute vec3 aPos; attribute vec3 aInf; attribute vec3 aNrm; attribute vec3 aNrmI;',
    'attribute float aSulc; attribute vec2 aN2; attribute float aSeed; attribute vec4 aM0; attribute vec4 aM1;',
    'uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel;',
    'uniform float uMorph; uniform float uT; uniform float uSeedMix; uniform float uTmsHot;',
    'uniform vec3 uF[7]; uniform vec3 uPh[7]; uniform vec3 uA[7]; uniform float uW[7]; uniform float uB[7];',
    'float activity() {',
    '  float m[7];',
    '  m[0] = aM0.x; m[1] = aM0.y; m[2] = aM0.z; m[3] = aM0.w; m[4] = aM1.x; m[5] = aM1.y; m[6] = aM1.z;',
    '  float tt = uT - aN2.x * 5.0;',
    '  float a = 0.0;',
    '  for (int k = 0; k < 7; k++) {',
    '    vec3 s = sin(uF[k] * tt + uPh[k]);',
    '    a += m[k] * (uB[k] + uW[k] * dot(uA[k], s));',
    '  }',
    '  a *= 0.35 + 1.25 * aM1.w;',
    '  float g = aN2.y / 0.11;',                                // TMS hotspot, sigma ~10 mm along the cortex
    '  return mix(a, aSeed, uSeedMix) + uTmsHot * exp(-0.5 * g * g);',
    '}',
    'vec3 hot(float t) { return mix(mix(vec3(0.80,0.07,0.05), vec3(1.0,0.47,0.06), smoothstep(0.0,0.45,t)), vec3(1.0,0.95,0.50), smoothstep(0.45,1.0,t)); }',
    'vec3 cold(float t) { return mix(mix(vec3(0.07,0.22,0.95), vec3(0.12,0.62,1.0), smoothstep(0.0,0.45,t)), vec3(0.62,0.94,1.0), smoothstep(0.45,1.0,t)); }'
  ].join('\n');

  var MESH_VS = 'precision highp float;\n' + COMMON + [
    'varying float vAct; varying float vSulc; varying vec3 vN; varying vec3 vV; varying float vGeo;',
    'void main() {',
    '  vGeo = min(aN2.y, 4.0);',
    '  vec3 p = mix(aPos, aInf, uMorph);',
    '  vec3 n = normalize(mix(aNrm, aNrmI, uMorph));',
    '  vec4 vp = uView * uModel * vec4(p, 1.0);',
    '  vN = (uModel * vec4(n, 0.0)).xyz;',
    '  vV = -vp.xyz;',
    '  vSulc = aSulc;',
    '  vAct = activity();',
    '  gl_Position = uProj * vp;',
    '}'
  ].join('\n');

  var MESH_FS = [
    'precision mediump float;',
    'varying float vAct; varying float vSulc; varying vec3 vN; varying vec3 vV; varying float vGeo;',
    'uniform float uThr; uniform vec3 uRingR; uniform vec3 uRingA;',
    'vec3 hot(float t) { return mix(mix(vec3(0.80,0.07,0.05), vec3(1.0,0.47,0.06), smoothstep(0.0,0.45,t)), vec3(1.0,0.95,0.50), smoothstep(0.45,1.0,t)); }',
    'vec3 cold(float t) { return mix(mix(vec3(0.07,0.22,0.95), vec3(0.12,0.62,1.0), smoothstep(0.0,0.45,t)), vec3(0.62,0.94,1.0), smoothstep(0.45,1.0,t)); }',
    'void main() {',
    '  vec3 n = normalize(vN); vec3 v = normalize(vV);',
    '  vec3 L1 = normalize(vec3(-0.45, 0.65, 0.75)); vec3 L2 = normalize(vec3(0.8, -0.1, 0.35));',
    '  float d = max(dot(n, L1), 0.0) * 0.78 + max(dot(n, L2), 0.0) * 0.30;',
    '  float g = mix(0.74, 0.30, vSulc);',
    '  vec3 base = vec3(g) * vec3(0.86, 0.91, 1.04) * (0.22 + 0.88 * d);',
    '  float fres = pow(1.0 - max(dot(n, v), 0.0), 2.6);',
    '  base += vec3(0.22, 0.50, 0.85) * fres * 0.55;',
    '  float s = abs(vAct);',
    '  float o = smoothstep(uThr, uThr + 0.07, s);',
    '  float t = clamp((s - uThr) / 0.65, 0.0, 1.0);',
    '  vec3 oc = vAct > 0.0 ? hot(t) : cold(t);',
    '  vec3 col = mix(base, oc * (0.62 + 0.50 * d) + oc * 0.18, o * 0.94);',
    '  vec3 h = normalize(L1 + v);',
    '  col += vec3(0.9, 0.95, 1.0) * pow(max(dot(n, h), 0.0), 36.0) * 0.14;',
    '  vec3 dr = (vec3(vGeo) - uRingR) / 0.04;',                      // TMS rings travelling along the cortex
    '  col += vec3(1.0, 0.80, 0.52) * dot(uRingA, exp(-dr * dr)) * 0.75;',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  var PTS_VS = 'precision highp float;\n' + COMMON + [
    'uniform float uThr; uniform float uPtScale;',
    'varying vec3 vCol; varying float vStr;',
    'void main() {',
    '  vec3 p = mix(aPos, aInf, uMorph);',
    '  vec3 n = normalize(mix(aNrm, aNrmI, uMorph));',
    '  float a = activity();',
    '  float s = abs(a) - uThr;',
    '  if (s <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); gl_PointSize = 0.0; vCol = vec3(0.0); vStr = 0.0; return; }',
    '  float t = clamp(s / 0.65, 0.0, 1.0);',
    '  vCol = a > 0.0 ? hot(t) : cold(t);',
    '  vStr = clamp(s * 2.2, 0.0, 1.0);',
    '  gl_Position = uProj * uView * uModel * vec4(p + n * 0.012, 1.0);',
    '  gl_PointSize = (3.0 + 22.0 * t) * uPtScale;',
    '}'
  ].join('\n');

  var PTS_FS = [
    'precision mediump float;',
    'varying vec3 vCol; varying float vStr;',
    'void main() {',
    '  vec2 q = gl_PointCoord - 0.5;',
    '  float a = exp(-dot(q, q) * 18.0) * 0.16 * vStr;',
    '  gl_FragColor = vec4(vCol * a, a);',
    '}'
  ].join('\n');

  var LINE_VS = [
    'precision highp float;',
    'attribute vec3 aP; attribute float aU; attribute float aPhase;',
    'uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform float uT;',
    'varying float vU; varying float vPulse;',
    'void main() {',
    '  vU = aU;',
    '  float x = fract(uT * 0.28 + aPhase) * 1.4 - 0.2;',
    '  vPulse = exp(-pow((x - aU) * 7.0, 2.0));',
    '  gl_Position = uProj * uView * uModel * vec4(aP, 1.0);',
    '}'
  ].join('\n');
  var LINE_FS = [
    'precision mediump float;',
    'uniform vec3 uCol; uniform float uStrength;',
    'varying float vU; varying float vPulse;',
    'void main() {',
    '  float edge = smoothstep(0.0, 0.08, vU) * smoothstep(1.0, 0.92, vU);',
    '  float a = uStrength * edge * (0.16 + 0.84 * vPulse);',
    '  gl_FragColor = vec4(uCol * a, a);',
    '}'
  ].join('\n');

  // TMS coil: copper windings and a graphite handle, lit like the cortex, translucent
  var COIL_VS = [
    'precision highp float;',
    'attribute vec3 aCP; attribute vec3 aCN; attribute float aCK;',
    'uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform mat4 uCoil;',
    'varying vec3 vN; varying vec3 vV; varying float vK;',
    'void main() {',
    '  vec4 vp = uView * uModel * (uCoil * vec4(aCP, 1.0));',
    '  vN = (uModel * (uCoil * vec4(aCN, 0.0))).xyz;',
    '  vV = -vp.xyz; vK = aCK;',
    '  gl_Position = uProj * vp;',
    '}'
  ].join('\n');
  var COIL_FS = [
    'precision mediump float;',
    'varying vec3 vN; varying vec3 vV; varying float vK;',
    'uniform float uGlow; uniform float uAlpha;',
    'void main() {',
    '  vec3 n = normalize(vN); vec3 v = normalize(vV);',
    '  vec3 L1 = normalize(vec3(-0.45, 0.65, 0.75));',
    '  float d = abs(dot(n, L1));',
    '  float fres = pow(1.0 - abs(dot(n, v)), 2.0);',
    '  float spec = pow(max(dot(n, normalize(L1 + v)), 0.0), 48.0);',
    '  float shell = 1.0 - step(0.5, vK), rim = step(0.5, vK) * (1.0 - step(1.5, vK)), grip = step(1.5, vK);',
    '  vec3 base = vec3(0.90, 0.92, 0.95) * shell + vec3(0.60, 0.63, 0.69) * rim + vec3(0.16, 0.17, 0.20) * grip;',
    '  vec3 col = base * (0.45 + 0.60 * d) + vec3(0.75, 0.85, 1.0) * fres * 0.35 + vec3(1.0) * spec * 0.5;',
    '  col += vec3(1.0, 0.62, 0.30) * uGlow * shell * 0.45;',
    '  float a = uAlpha * min(1.0, 0.26 * shell + 0.60 * rim + 0.85 * grip + 0.25 * fres + 0.18 * uGlow * shell);',
    '  gl_FragColor = vec4(col * a, a);',
    '}'
  ].join('\n');

  // magnetic field "particles": glowing sprites along the field loops, brightness travelling with time
  var FIELD_VS = [
    'precision highp float;',
    'attribute vec3 aP; attribute float aU; attribute float aPhase;',
    'uniform mat4 uProj; uniform mat4 uView; uniform mat4 uModel; uniform float uT; uniform float uSize;',
    'varying float vA;',
    'void main() {',
    '  float x = fract(uT * 0.45 + aPhase);',
    '  float d1 = abs(x - aU), d2 = abs(fract(x + 0.5) - aU);',
    '  d1 = min(d1, 1.0 - d1); d2 = min(d2, 1.0 - d2);',
    '  vA = exp(-d1 * d1 * 160.0) + exp(-d2 * d2 * 160.0) + 0.12;',
    '  gl_Position = uProj * uView * uModel * vec4(aP, 1.0);',
    '  gl_PointSize = uSize * (0.55 + 0.9 * min(vA, 1.0));',
    '}'
  ].join('\n');
  var FIELD_FS = [
    'precision mediump float;',
    'uniform vec3 uCol; uniform float uStrength;',
    'varying float vA;',
    'void main() {',
    '  vec2 q = gl_PointCoord - 0.5;',
    '  float a = exp(-dot(q, q) * 14.0) * vA * uStrength;',
    '  gl_FragColor = vec4(uCol * a, a);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  function program(vs, fs) {
    var p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, fs));
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    var info = { p: p, a: {}, u: {} }, i, n;
    n = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
    for (i = 0; i < n; i++) { var aa = gl.getActiveAttrib(p, i); info.a[aa.name] = gl.getAttribLocation(p, aa.name); }
    n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (i = 0; i < n; i++) { var uu = gl.getActiveUniform(p, i); var nm = uu.name.replace('[0]', ''); info.u[nm] = gl.getUniformLocation(p, nm); }
    return info;
  }

  var progMesh, progPts, progLine, progCoil, progField;
  try {
    progMesh = program(MESH_VS, MESH_FS);
    progPts = program(PTS_VS, PTS_FS);
    progLine = program(LINE_VS, LINE_FS);
    progCoil = program(COIL_VS, COIL_FS);
    progField = program(FIELD_VS, FIELD_FS);
  } catch (err) {
    if (window.console) console.error('[brain] shader error', err);
    hero.classList.remove('webgl'); hero.classList.add('no-webgl');
    return;
  }

  /* --------------------------------------------------------------- buffers */
  function buf(data, usage) {
    var b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW);
    return b;
  }
  var sulcF = new Float32Array(NV), m0 = new Float32Array(NV * 4), m1 = new Float32Array(NV * 4);
  for (v = 0; v < NV; v++) {
    sulcF[v] = sulcQ[v] / 255;
    m0[4 * v] = M[1][v]; m0[4 * v + 1] = M[2][v]; m0[4 * v + 2] = M[3][v]; m0[4 * v + 3] = M[4][v];
    m1[4 * v] = M[5][v]; m1[4 * v + 1] = M[6][v]; m1[4 * v + 2] = M[7][v]; m1[4 * v + 3] = N1[v];
  }
  var seedArr = new Float32Array(NV), n2geo = new Float32Array(NV * 2);
  for (v = 0; v < NV; v++) { n2geo[2 * v] = N2[v]; n2geo[2 * v + 1] = TMS.dist[v]; }
  var B_ = {
    aPos: [buf(P), 3], aInf: [buf(PI), 3], aNrm: [buf(NP), 3], aNrmI: [buf(NI), 3],
    aSulc: [buf(sulcF), 1], aN2: [buf(n2geo), 2], aM0: [buf(m0), 4], aM1: [buf(m1), 4],
    aSeed: [buf(seedArr, gl.DYNAMIC_DRAW), 1]
  };
  var ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
  var lineBuf = gl.createBuffer(), lineCount = 0;

  // figure-8 coil housing in its own frame (x = wing axis, y = handle, z = away from the head), brain units
  var COIL = (function () {
    var mm = 1 / R_MM, pos = [], nrm = [], kind = [], ind = [];
    function vtx(x, y, z, nx, ny, nz, k) { pos.push(x, y, z); nrm.push(nx, ny, nz); kind.push(k); return pos.length / 3 - 1; }
    var R = 17 * mm, c = 0.9 * R, T = 7 * mm, N = 128, ox = [], oy = [], i, j;
    // outline of two overlapping discs, star-shaped from the junction centre
    for (i = 0; i < N; i++) {
      var ph = i / N * 6.2832, cs = Math.cos(ph), sn = Math.sin(ph), r = 0;
      [-c, c].forEach(function (cx) { var t = cx * cs + Math.sqrt(Math.max(0, R * R - cx * cx * sn * sn)); if (t > r) r = t; });
      ox.push(r * cs); oy.push(r * sn);
    }
    var ct = vtx(0, 0, T, 0, 0, 1, 0), cb = vtx(0, 0, 0, 0, 0, -1, 0), top = [], bot = [], st = [], sb = [];
    for (i = 0; i < N; i++) { top.push(vtx(ox[i], oy[i], T, 0, 0, 1, 0)); bot.push(vtx(ox[i], oy[i], 0, 0, 0, -1, 0)); }
    for (i = 0; i < N; i++) { j = (i + 1) % N; ind.push(ct, top[i], top[j], cb, bot[j], bot[i]); }
    for (i = 0; i < N; i++) {                                   // side wall, in-plane outward normals
      var a = (i + N - 1) % N, b = (i + 1) % N, tx = ox[b] - ox[a], ty = oy[b] - oy[a], l = Math.sqrt(tx * tx + ty * ty);
      st.push(vtx(ox[i], oy[i], T, ty / l, -tx / l, 0, 1)); sb.push(vtx(ox[i], oy[i], 0, ty / l, -tx / l, 0, 1));
    }
    for (i = 0; i < N; i++) { j = (i + 1) % N; ind.push(sb[i], sb[j], st[i], sb[j], st[j], st[i]); }
    // handle: thin capped tube leaving the housing at the junction's edge, slightly raised
    (function tube(A, B, rad, k) {
      var S = 20, base = pos.length / 3;
      var dx = B[0] - A[0], dy = B[1] - A[1], dz = B[2] - A[2], L = Math.sqrt(dx * dx + dy * dy + dz * dz);
      var ax = dx / L, ay = dy / L, az = dz / L;
      var qx = 0, qy = az, qz = -ay, ql = Math.sqrt(qx * qx + qy * qy + qz * qz); qx /= ql; qy /= ql; qz /= ql;
      var px = qy * az - qz * ay, py = qz * ax - qx * az, pz = qx * ay - qy * ax;
      for (var t = 0; t <= S; t++) {
        var an = t / S * 6.2832, co = Math.cos(an), si = Math.sin(an);
        var nx = px * co + qx * si, ny = py * co + qy * si, nz = pz * co + qz * si;
        vtx(A[0] + nx * rad, A[1] + ny * rad, A[2] + nz * rad, nx, ny, nz, k);
        vtx(B[0] + nx * rad, B[1] + ny * rad, B[2] + nz * rad, nx, ny, nz, k);
      }
      for (t = 0; t < S; t++) { var o = base + 2 * t; ind.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      var cap = vtx(B[0], B[1], B[2], ax, ay, az, k);
      for (t = 0; t < S; t++) ind.push(cap, base + 2 * t + 1, base + 2 * t + 3);
    })([0, Math.sqrt(R * R - c * c) - 0.5 * mm, 0.5 * T], [0, Math.sqrt(R * R - c * c) + 26 * mm, 0.5 * T + 5 * mm], 1.8 * mm, 2);
    return {
      p: buf(new Float32Array(pos)), n: buf(new Float32Array(nrm)), k: buf(new Float32Array(kind)),
      i: (function () { var bf = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, bf); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(ind), gl.STATIC_DRAW); return bf; })(),
      count: ind.length
    };
  })();

  function bindAttribs(info) {
    for (var name in info.a) {
      var loc = info.a[name], b = B_[name];
      if (loc < 0 || !b) continue;
      gl.bindBuffer(gl.ARRAY_BUFFER, b[0]);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, b[1], gl.FLOAT, false, 0, 0);
    }
  }
  function disableAttribs(info) { for (var n in info.a) if (info.a[n] >= 0) gl.disableVertexAttribArray(info.a[n]); }

  /* ---------------------------------------------------------------- matrix */
  function persp(fovy, asp, near, far) {
    var f = 1 / Math.tan(fovy / 2), nf = 1 / (near - far);
    return new Float32Array([f / asp, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) * nf, -1, 0, 0, 2 * far * near * nf, 0]);
  }
  function modelMat(yaw, pitch) {
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // M = Rx(pitch) * Ry(yaw), column-major
    return new Float32Array([
      cy, sp * sy, -cp * sy, 0,
      0, cp, sp, 0,
      sy, -sp * cy, cp * cy, 0,
      0, 0, 0, 1
    ]);
  }

  /* ----------------------------------------------------------------- state */
  var S = {
    t: 0, last: 0, running: false, visible: true, paused: reduceMotion,
    yaw: 1.05, pitch: 0.22, vyaw: 0, vpitch: 0, auto: 0.11,
    morph: 0, morphTarget: 0,
    focusIdx: 0, focusT: 0, focus: ORDER[0], hold: 0,
    seedV: -1, seedMix: 0, seedTarget: 0, seedUntil: 0, seedNet: 0,
    dragging: false, px: 0, py: 0, downT: 0, downX: 0, downY: 0, moved: 0,
    proj: null, view: null, model: null, w: 1, h: 1, dpr: 1, ptScale: 1, ox: 0, oy: 0,
    // TMS: phase 0 idle, 1 turning the target into view, 2 train + network response (timed in S.t)
    tms: { phase: 0, t0: 0, last: 0, first: 0, aimYaw: 0 }, tmsHot: 0, tmsGlow: 0, tmsResp: 0, tmsLines: false,
    coilU: null, coilH: 0, coilV: -1
  };
  focusW[S.focus] = 1;

  // Boxes the brain must stay clear of (px, relative to the canvas), each grown by a margin:
  // every line of the name/role text, the buttons and icons, the HUD panel and the caption.
  function obstacles(r) {
    var out = [];
    if (!document.createRange) return out;
    var rg = document.createRange();
    function add(b, m) {
      if (b && b.width > 0 && b.height > 0)
        out.push({ l: b.left - r.left - m, t: b.top - r.top - m, r: b.right - r.left + m, b: b.bottom - r.top + m });
    }
    var hc = hero.querySelector('.hero-content');
    if (hc) {
      Array.prototype.forEach.call(hc.querySelectorAll('.eyebrow, h1, .role'), function (el) {
        rg.selectNodeContents(el);
        Array.prototype.forEach.call(rg.getClientRects(), function (b) { add(b, 24); });
      });
      Array.prototype.forEach.call(hc.querySelectorAll('.hero-links a, .socials a'), function (el) { add(el.getBoundingClientRect(), 22); });
    }
    var hud = hero.querySelector('.hud');
    if (hud) add(hud.getBoundingClientRect(), 16);
    var cap = hero.querySelector('.hero-caption');
    if (cap) { rg.selectNodeContents(cap); add(rg.getBoundingClientRect(), 16); }
    return out;
  }

  // The turning brain (pial or inflated, any yaw, with the TMS coil and its field at the home target) fills
  // an ellipse around its centre, measured on screen in units of radPx: ±1.12 across, 0.77 above, 0.83 below.
  var EX = 1.14, EUP = 0.80, EDN = 0.88;
  function fits(cx, cy, rad, obs, W, H) {
    var ax = EX * rad, ay = (EUP + EDN) / 2 * rad, ey = cy + (EDN - EUP) / 2 * rad, k = ax / ay;
    if (cy - EUP * rad < 72 || cy + EDN * rad > H - 8 || cx + 0.96 * ax > W - 6 || cx - ax < 0) return false;
    for (var i = 0; i < obs.length; i++) {
      var o = obs[i];
      var dx = Math.max(o.l - cx, 0, cx - o.r), dy = Math.max(o.t - ey, 0, ey - o.b) * k;
      if (dx * dx + dy * dy < ax * ax) return false;
    }
    return true;
  }
  // Largest brain (down to 60 %) that fits, placed as close as possible to its preferred spot
  // (right of centre, a little above the middle).
  function placeWide(r) {
    var W = r.width, H = r.height, obs = obstacles(r);
    var rmax = Math.min(H * 0.46, W * 0.30), px = W * 0.64, py = H * 0.45;
    var hudEl = hero.querySelector('.hud'), hb = hudEl && hudEl.getBoundingClientRect();
    if (hb && hb.width) {           // aim for the middle of the free space right above the HUD strip
      px = (hb.left + hb.right) / 2 - r.left;
      py = (72 + (hb.top - r.top)) / 2;
    }
    for (var s = 1; s >= 0.6; s -= 0.02) {
      var rad = rmax * s, best = null, bd = Infinity;
      for (var gx = 0; gx <= 64; gx++) {
        var cx = W * (0.3 + 0.7 * gx / 64);
        for (var gy = 0; gy <= 40; gy++) {
          var cy = H * (0.12 + 0.76 * gy / 40);
          var d = (cx - px) * (cx - px) + 1.6 * (cy - py) * (cy - py);
          if (d < bd && fits(cx, cy, rad, obs, W, H)) { bd = d; best = [cx, cy]; }
        }
      }
      if (best) return { rad: rad, x: best[0], y: best[1] };
    }
    return { rad: rmax * 0.6, x: px, y: py };   // nothing fits (very small window): best effort
  }

  function resize() {
    var r = canvas.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, r.width < 700 ? 1.6 : 2);
    var w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    S.w = r.width; S.h = r.height; S.dpr = dpr;
    var wide = r.width > 900;
    var fov = 30 * Math.PI / 180, radPx, cx, cy;
    if (wide) {
      // desktop: brain right of centre, clear of the text, the HUD panel and the caption while it turns
      var pl = placeWide(r);
      radPx = pl.rad; cx = 2 * pl.x / r.width - 1; cy = 1 - 2 * pl.y / r.height;
    } else {
      // phone/tablet: brain sits in the free band between the nav and the text stack
      var stack = hero.querySelector('.hero-stack');
      var top = 64, bottom = stack ? stack.offsetTop - 4 : r.height * 0.5;
      if (bottom - top < 180) bottom = top + 180;
      var midY = (top + bottom) / 2;
      radPx = Math.min(r.width * 0.47, (bottom - top) * 0.5);
      cx = 0; cy = 1 - 2 * midY / r.height;
    }
    var ndcR = radPx / (r.height / 2);
    var dist = 1 / (ndcR * Math.tan(fov / 2));
    var pr = persp(fov, r.width / r.height, Math.max(0.1, dist - 3), dist + 3);
    pr[8] -= cx; pr[9] -= cy; // shift the brain on screen (clip.xy += c * clip.w)
    S.proj = pr; S.ox = cx; S.oy = cy;
    S.view = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, -dist, 1]);
    S.ptScale = dpr * Math.max(0.55, Math.min(1.4, radPx / 300));
    gl.viewport(0, 0, w, h);
  }

  function curPos(i, out) {
    var m = S.morph, a = 1 - m;
    out[0] = P[3 * i] * a + PI[3 * i] * m;
    out[1] = P[3 * i + 1] * a + PI[3 * i + 1] * m;
    out[2] = P[3 * i + 2] * a + PI[3 * i + 2] * m;
    return out;
  }

  /* --------------------------------------------------- hubs + arc geometry */
  function hubsFor(k, n) {
    var cand = [];
    for (var i = 0; i < NV; i++) if (lab[i] === k) cand.push(i);
    if (!cand.length) return [];
    var hubs = [cand[Math.floor(cand.length * 0.37)]], dmin = new Float32Array(cand.length).fill(1e9);
    while (hubs.length < n) {
      var h = hubs[hubs.length - 1], best = -1, bd = -1;
      for (var c = 0; c < cand.length; c++) {
        var q = cand[c];
        var dx = P[3 * q] - P[3 * h], dy = P[3 * q + 1] - P[3 * h + 1], dz = P[3 * q + 2] - P[3 * h + 2];
        var d = dx * dx + dy * dy + dz * dz;
        if (d < dmin[c]) dmin[c] = d;
        if (dmin[c] > bd) { bd = dmin[c]; best = q; }
      }
      hubs.push(best);
    }
    return hubs;
  }
  var HUBS = [null];
  for (k = 1; k <= 7; k++) HUBS.push(hubsFor(k, 10));

  function edgesFor(k) {
    var h = HUBS[k], E = {}, out = [];
    for (var i = 0; i < h.length; i++) {
      var ds = [];
      for (var j = 0; j < h.length; j++) if (j !== i) {
        var a = h[i] * 3, b = h[j] * 3;
        var dx = P[a] - P[b], dy = P[a + 1] - P[b + 1], dz = P[a + 2] - P[b + 2];
        ds.push([dx * dx + dy * dy + dz * dz, j]);
      }
      ds.sort(function (x, y) { return x[0] - y[0]; });
      for (var q = 0; q < 2; q++) {
        var key = Math.min(i, ds[q][1]) + '-' + Math.max(i, ds[q][1]);
        if (!E[key]) { E[key] = 1; out.push([h[i], h[ds[q][1]]]); }
      }
    }
    return out;
  }
  var EDGES = [null];
  for (k = 1; k <= 7; k++) EDGES.push(edgesFor(k));

  var SEG = 28;
  function buildLines() {
    var pairs;
    if (S.tmsLines) {
      pairs = HUBS[respNet()].map(function (hb) { return [TMS.v, hb]; });
    } else if (S.seedV >= 0 && S.seedNet > 0) {
      pairs = HUBS[S.seedNet].map(function (hb) { return [S.seedV, hb]; });
    } else {
      pairs = EDGES[S.focus];
    }
    var data = new Float32Array(pairs.length * SEG * 2 * 5), o = 0;
    var a = new Float32Array(3), b = new Float32Array(3), r2 = rng(pairs.length * 31 + S.focus);
    for (var e = 0; e < pairs.length; e++) {
      curPos(pairs[e][0], a); curPos(pairs[e][1], b);
      var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 + 0.12, mz = (a[2] + b[2]) / 2;
      var len = Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]));
      var ml = Math.sqrt(mx * mx + my * my + mz * mz) || 1;
      var lift = 0.22 + len * 0.5;
      var cxp = mx + mx / ml * lift, cyp = my + my / ml * lift, czp = mz + mz / ml * lift;
      var ph = r2();
      for (var s = 0; s < SEG; s++) {
        for (var w = 0; w < 2; w++) {
          var u = (s + w) / SEG, iu = 1 - u;
          data[o++] = iu * iu * a[0] + 2 * iu * u * cxp + u * u * b[0];
          data[o++] = iu * iu * a[1] + 2 * iu * u * cyp + u * u * b[1];
          data[o++] = iu * iu * a[2] + 2 * iu * u * czp + u * u * b[2];
          data[o++] = u; data[o++] = ph;
        }
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    lineCount = pairs.length * SEG * 2;
  }

  /* ---------------------------------------------------------------- seeding */
  function setSeed(vtx, sticky) {
    var now = performance.now();
    S.seedUntil = now + (sticky ? 6000 : 1600);
    S.seedTarget = 1;
    if (vtx === S.seedV) return;
    S.seedV = vtx;
    var k = lab[vtx]; S.seedNet = k;
    var sx = P[3 * vtx], sy = P[3 * vtx + 1], sz = P[3 * vtx + 2];
    var sig = 10 / R_MM, inv = 1 / (2 * sig * sig);
    var anti = k ? ANTI[k] : [];
    for (var i = 0; i < NV; i++) {
      var dx = P[3 * i] - sx, dy = P[3 * i + 1] - sy, dz = P[3 * i + 2] - sz;
      var val = Math.exp(-(dx * dx + dy * dy + dz * dz) * inv) * 1.35;
      if (k) {
        var net = M[k][i] * (0.30 + 0.95 * N1[i]);
        if (net > val) val = net;
        for (var q = 0; q < anti.length; q++) val -= 0.95 * M[anti[q]][i] * (0.25 + 0.9 * N1[i]);
      }
      seedArr[i] = val;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, B_.aSeed[0]);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, seedArr);
    buildLines();
    updateHud(true);
  }

  // nearest front-facing vertex under the pointer (CSS px)
  var tmp3 = new Float32Array(3);
  function pick(cx, cy) {
    var pm = S.proj, vm = S.view, mm = S.model;
    if (!pm || !mm) return -1;
    var best = -1, bestZ = Infinity, r2 = 24 * 24;
    var m = S.morph;
    for (var i = 0; i < NV; i++) {
      if (lab[i] === 0) continue;
      // facing test (view dir is -z, camera looks down -z; front faces have n_view.z > 0)
      var nx = NP[3 * i] * (1 - m) + NI[3 * i] * m, ny = NP[3 * i + 1] * (1 - m) + NI[3 * i + 1] * m, nz = NP[3 * i + 2] * (1 - m) + NI[3 * i + 2] * m;
      var nvz = mm[2] * nx + mm[6] * ny + mm[10] * nz;
      if (nvz < 0.15) continue;
      curPos(i, tmp3);
      var x = mm[0] * tmp3[0] + mm[4] * tmp3[1] + mm[8] * tmp3[2];
      var y = mm[1] * tmp3[0] + mm[5] * tmp3[1] + mm[9] * tmp3[2];
      var z = mm[2] * tmp3[0] + mm[6] * tmp3[1] + mm[10] * tmp3[2] + vm[14];
      var cxp = pm[0] * x + pm[8] * z, cyp = pm[5] * y + pm[9] * z, w = -z;
      var sx = (cxp / w * 0.5 + 0.5) * S.w, sy = (1 - (cyp / w * 0.5 + 0.5)) * S.h;
      var dx = sx - cx, dy = sy - cy, d2 = dx * dx + dy * dy;
      if (d2 < r2 && w < bestZ) { bestZ = w; best = i; }
    }
    return best;
  }
  function project(i) {
    var mm = S.model, pm = S.proj, vm = S.view;
    curPos(i, tmp3);
    var x = mm[0] * tmp3[0] + mm[4] * tmp3[1] + mm[8] * tmp3[2];
    var y = mm[1] * tmp3[0] + mm[5] * tmp3[1] + mm[9] * tmp3[2];
    var z = mm[2] * tmp3[0] + mm[6] * tmp3[1] + mm[10] * tmp3[2] + vm[14];
    var w = -z;
    var m = S.morph;
    var nx = NP[3 * i] * (1 - m) + NI[3 * i] * m, ny = NP[3 * i + 1] * (1 - m) + NI[3 * i + 1] * m, nz = NP[3 * i + 2] * (1 - m) + NI[3 * i + 2] * m;
    return {
      x: ((pm[0] * x + pm[8] * z) / w * 0.5 + 0.5) * S.w,
      y: (1 - ((pm[5] * y + pm[9] * z) / w * 0.5 + 0.5)) * S.h,
      front: (mm[2] * nx + mm[6] * ny + mm[10] * nz) > 0.05
    };
  }

  /* -------------------------------------------------------------- dynamics */
  function signal(k, t) { // k = 1..7, same formula as the shader without the local lag
    var b = 3 * (k - 1), s = 0;
    for (var j = 0; j < 3; j++) s += UA[b + j] * Math.sin(UF[b + j] * t + UP[b + j]);
    return UB[k - 1] + UW[k - 1] * s;
  }
  function updateDynamics(dt) {
    if (!S.paused) {
      S.focusT += dt;
      if (S.hold > 0) S.hold -= dt;
      else if (S.focusT > DWELL) { S.focusT = 0; S.focusIdx = (S.focusIdx + 1) % ORDER.length; setFocus(ORDER[S.focusIdx], false); }
    }
    var rate = Math.min(1, dt * 0.9);
    for (var k = 1; k <= 7; k++) focusW[k] += ((k === S.focus ? 1 : 0) - focusW[k]) * rate;
    for (k = 1; k <= 7; k++) { UW[k - 1] = 0.30 + 0.34 * focusW[k]; UB[k - 1] = 0.80 * focusW[k]; }
    for (k = 1; k <= 7; k++) for (var q = 0; q < ANTI[k].length; q++) UB[ANTI[k][q] - 1] -= 0.40 * focusW[k];
    var rk = respNet() - 1; UB[rk] += 0.08 * S.tmsResp; UW[rk] += 0.04 * S.tmsResp;   // the stimulated network responds
  }
  function setFocus(k, user) {
    if (k === S.focus && !user) return;
    S.focus = k;
    if (user) { S.hold = 14; S.focusT = 0; var p = ORDER.indexOf(k); if (p >= 0) S.focusIdx = p; }
    if (S.seedV < 0 || S.seedMix < 0.05) buildLines();
    updateHud(true);
  }

  /* ------------------------------------------------------------------- HUD */
  var hud = {
    net: document.getElementById('hud-net'), dot: document.getElementById('hud-dot'),
    meta: document.getElementById('hud-meta'), vol: document.getElementById('hud-vol'),
    trace: document.getElementById('hud-trace'), marker: document.getElementById('seed-marker'),
    chips: document.querySelectorAll('[data-net]'), inflate: document.getElementById('hud-inflate'),
    pause: document.getElementById('hud-pause')
  };
  function rgb(k, a) { var c = NET[k].rgb; return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (a == null ? 1 : a) + ')'; }
  var hudShown = -1, lastHud = 0;
  function updateHud(force) {
    var now = performance.now();
    if (!force && now - lastHud < 120) return;
    lastHud = now;
    var T = S.tms, tau = S.t - T.t0;
    if (T.phase === 1 || (T.phase === 2 && tau < TMS_TRAIN + TMS_GAP)) {
      if (hud.net && (force || hudShown !== -2)) {
        hudShown = -2;
        hud.net.textContent = 'TMS → ' + NET[respNet()].name;
        if (hud.dot) hud.dot.style.background = '#ffb14a';
        for (var i0 = 0; i0 < hud.chips.length; i0++) hud.chips[i0].classList.remove('on');
      }
      if (hud.meta) hud.meta.textContent = T.phase === 1 ? 'positioning coil' : '20 Hz rTMS';
      if (hud.vol) hud.vol.textContent = 'TR 0.72 s · vol ' + ('000' + Math.floor(S.t / 0.72)).slice(-4);
      return;
    }
    if (T.phase === 2) {
      if (hud.net && (force || hudShown !== -3)) {
        hudShown = -3;
        var rn = respNet();
        hud.net.textContent = NET[rn].name + ' · post-TMS';
        if (hud.dot) hud.dot.style.background = rgb(rn);
        for (var i1 = 0; i1 < hud.chips.length; i1++) hud.chips[i1].classList.toggle('on', +hud.chips[i1].getAttribute('data-net') === rn);
      }
      if (hud.meta) hud.meta.textContent = 'illustrative';
      if (hud.vol) hud.vol.textContent = 'TR 0.72 s · vol ' + ('000' + Math.floor(S.t / 0.72)).slice(-4);
      return;
    }
    var seeded = S.seedV >= 0 && S.seedMix > 0.5;
    var k = seeded && S.seedNet ? S.seedNet : S.focus;
    if (hud.net && (force || hudShown !== k * 10 + (seeded ? 1 : 0))) {
      hudShown = k * 10 + (seeded ? 1 : 0);
      hud.net.textContent = NET[k].name;
      if (hud.dot) hud.dot.style.background = rgb(k);
      for (var i = 0; i < hud.chips.length; i++) {
        var c = hud.chips[i]; c.classList.toggle('on', +c.getAttribute('data-net') === k);
      }
    }
    if (hud.meta) {
      if (seeded) {
        var x = Math.round(P[3 * S.seedV] * R_MM + CEN[0]), y = Math.round(-P[3 * S.seedV + 2] * R_MM + CEN[1]), z = Math.round(P[3 * S.seedV + 1] * R_MM + CEN[2]);
        hud.meta.textContent = 'coil · ' + (S.seedV < NV / 2 ? 'LH' : 'RH') + ' (' + x + ', ' + y + ', ' + z + ') mm';
      } else {
        hud.meta.textContent = 'resting state · |z| > 2.3';
      }
    }
    if (hud.vol) hud.vol.textContent = 'TR 0.72 s · vol ' + ('000' + Math.floor(S.t / 0.72)).slice(-4);
  }

  // BOLD trace (2D canvas)
  var tctx = hud.trace ? hud.trace.getContext('2d') : null;
  var HIST = 160, hist = new Float32Array(HIST), histA = new Float32Array(HIST), histN = 0, histT = 0;
  function sampleTrace(dt) {
    histT += dt;
    if (histT < 0.12 && histN > 0) return;
    histT = 0;
    var seeded = S.seedV >= 0 && S.seedMix > 0.5;
    var k = seeded && S.seedNet ? S.seedNet : S.focus;
    var anti = ANTI[k][0] || 0;
    if (k !== sampleTrace.k) { // shown network changed: redraw its recent past so the trace stays continuous
      sampleTrace.k = k;
      for (var i = 0; i < HIST; i++) {
        var tp = S.t - (HIST - 1 - i) * 0.12;
        hist[i] = signal(k, tp); histA[i] = anti ? signal(anti, tp) : NaN;
      }
      histN = HIST;
    }
    hist.copyWithin(0, 1); histA.copyWithin(0, 1);
    hist[HIST - 1] = signal(k, S.t);
    histA[HIST - 1] = anti ? signal(anti, S.t) : NaN;
    if (histN < HIST) histN++;
  }
  function drawTrace() {
    if (!tctx) return;
    var c = hud.trace, r = c.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = Math.round(r.width * dpr), H = Math.round(r.height * dpr);
    if (!W || !H) return;
    if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
    tctx.clearRect(0, 0, W, H);
    var mid = H * 0.55, sc = H * 0.36;
    tctx.strokeStyle = 'rgba(160,180,210,0.18)'; tctx.lineWidth = dpr;
    tctx.beginPath(); tctx.moveTo(0, mid); tctx.lineTo(W, mid); tctx.stroke();
    tctx.setLineDash([2 * dpr, 3 * dpr]);
    tctx.beginPath(); tctx.moveTo(0, mid - 0.42 * sc); tctx.lineTo(W, mid - 0.42 * sc); tctx.stroke();
    tctx.setLineDash([]);
    var k = (S.seedV >= 0 && S.seedMix > 0.5 && S.seedNet) ? S.seedNet : S.focus;
    function line(arr, col, wdt) {
      tctx.strokeStyle = col; tctx.lineWidth = wdt * dpr; tctx.beginPath();
      var started = false;
      for (var i = HIST - histN; i < HIST; i++) {
        var val = arr[i]; if (isNaN(val)) { started = false; continue; }
        var x = i / (HIST - 1) * W, y = mid - val * sc;
        if (!started) { tctx.moveTo(x, y); started = true; } else tctx.lineTo(x, y);
      }
      tctx.stroke();
    }
    line(histA, 'rgba(110,170,255,0.75)', 1.4);
    var c3 = NET[k].rgb, br = [Math.min(255, c3[0] + 70), Math.min(255, c3[1] + 70), Math.min(255, c3[2] + 70)];
    // soft fill under the main trace
    var g = tctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgba(' + br.join(',') + ',0.28)'); g.addColorStop(1, 'rgba(' + br.join(',') + ',0)');
    tctx.fillStyle = g; tctx.beginPath(); tctx.moveTo((HIST - histN) / (HIST - 1) * W, H);
    for (var i2 = HIST - histN; i2 < HIST; i2++) tctx.lineTo(i2 / (HIST - 1) * W, mid - hist[i2] * sc);
    tctx.lineTo(W, H); tctx.closePath(); tctx.fill();
    line(hist, 'rgb(' + br.join(',') + ')', 2);
    // playhead
    var yEnd = mid - hist[HIST - 1] * sc;
    tctx.fillStyle = '#fff'; tctx.beginPath(); tctx.arc(W - 3 * dpr, yEnd, 2.6 * dpr, 0, 6.283); tctx.fill();
  }

  /* --------------------------------------------------------------- drawing */
  function setCommonUniforms(info) {
    var u = info.u;
    gl.uniformMatrix4fv(u.uProj, false, S.proj);
    gl.uniformMatrix4fv(u.uView, false, S.view);
    gl.uniformMatrix4fv(u.uModel, false, S.model);
    if (u.uMorph) gl.uniform1f(u.uMorph, S.morph);
    if (u.uT) gl.uniform1f(u.uT, S.t);
    if (u.uSeedMix) gl.uniform1f(u.uSeedMix, S.seedMix);
    if (u.uTmsHot) gl.uniform1f(u.uTmsHot, S.tmsHot);
    if (u.uRingR) { gl.uniform3fv(u.uRingR, ringR); gl.uniform3fv(u.uRingA, ringA); }
    if (u.uF) { gl.uniform3fv(u.uF, UF); gl.uniform3fv(u.uPh, UP); gl.uniform3fv(u.uA, UA); gl.uniform1fv(u.uW, UW); gl.uniform1fv(u.uB, UB); }
    if (u.uThr) gl.uniform1f(u.uThr, 0.42);
  }
  function draw() {
    S.model = modelMat(S.yaw, S.pitch);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK); gl.frontFace(WINDING_CW ? gl.CW : gl.CCW);
    gl.disable(gl.BLEND); gl.depthMask(true);

    gl.useProgram(progMesh.p);
    setCommonUniforms(progMesh);
    bindAttribs(progMesh);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.drawElements(gl.TRIANGLES, NF * 3, gl.UNSIGNED_SHORT, 0);
    disableAttribs(progMesh);

    // TMS coil: translucent housing drawn after the cortex (back faces, then front faces) with depth test,
    // so the brain hides it when it turns away; field lines flow through the head under the junction
    var cf = coilFacing(), calpha = sstep(-0.05, 0.35, cf);
    if (calpha > 0.01) {
      var CM = coilMatrix();
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
      gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW);
      gl.useProgram(progCoil.p);
      var cu = progCoil.u, ca = progCoil.a;
      gl.uniformMatrix4fv(cu.uProj, false, S.proj);
      gl.uniformMatrix4fv(cu.uView, false, S.view);
      gl.uniformMatrix4fv(cu.uModel, false, S.model);
      gl.uniformMatrix4fv(cu.uCoil, false, CM);
      gl.uniform1f(cu.uGlow, S.tmsGlow);
      gl.uniform1f(cu.uAlpha, calpha);
      gl.bindBuffer(gl.ARRAY_BUFFER, COIL.p); gl.enableVertexAttribArray(ca.aCP); gl.vertexAttribPointer(ca.aCP, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, COIL.n); gl.enableVertexAttribArray(ca.aCN); gl.vertexAttribPointer(ca.aCN, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, COIL.k); gl.enableVertexAttribArray(ca.aCK); gl.vertexAttribPointer(ca.aCK, 1, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, COIL.i);
      gl.cullFace(gl.FRONT); gl.drawElements(gl.TRIANGLES, COIL.count, gl.UNSIGNED_SHORT, 0);
      gl.cullFace(gl.BACK); gl.drawElements(gl.TRIANGLES, COIL.count, gl.UNSIGNED_SHORT, 0);
      disableAttribs(progCoil);
      gl.disable(gl.CULL_FACE);

      buildField(CM);
      var fieldA = calpha * sstep(0.35, 0.75, cf);   // field only while the coil faces the viewer
      gl.blendFunc(gl.ONE, gl.ONE); gl.disable(gl.DEPTH_TEST);
      gl.useProgram(progLine.p);
      var fu = progLine.u;
      gl.uniformMatrix4fv(fu.uProj, false, S.proj);
      gl.uniformMatrix4fv(fu.uView, false, S.view);
      gl.uniformMatrix4fv(fu.uModel, false, S.model);
      gl.uniform1f(fu.uT, S.t * (1.6 + 2.4 * S.tmsGlow));
      gl.uniform3f(fu.uCol, 0.55, 0.82, 1.0);
      gl.uniform1f(fu.uStrength, fieldA * (0.16 + 0.8 * S.tmsGlow));
      gl.bindBuffer(gl.ARRAY_BUFFER, fieldBuf);
      gl.enableVertexAttribArray(progLine.a.aP); gl.vertexAttribPointer(progLine.a.aP, 3, gl.FLOAT, false, 20, 0);
      gl.enableVertexAttribArray(progLine.a.aU); gl.vertexAttribPointer(progLine.a.aU, 1, gl.FLOAT, false, 20, 12);
      gl.enableVertexAttribArray(progLine.a.aPhase); gl.vertexAttribPointer(progLine.a.aPhase, 1, gl.FLOAT, false, 20, 16);
      gl.drawArrays(gl.LINES, 0, FIELD_K * FIELD_S * 2);
      disableAttribs(progLine);
      // glowing particles flowing along the same loops (every other vertex of the line list)
      gl.useProgram(progField.p);
      var pu = progField.u, pa = progField.a;
      gl.uniformMatrix4fv(pu.uProj, false, S.proj);
      gl.uniformMatrix4fv(pu.uView, false, S.view);
      gl.uniformMatrix4fv(pu.uModel, false, S.model);
      gl.uniform1f(pu.uT, S.t * (0.7 + 1.6 * S.tmsGlow));
      gl.uniform1f(pu.uSize, 9.0 * S.ptScale);
      gl.uniform3f(pu.uCol, 0.55, 0.82, 1.0);
      gl.uniform1f(pu.uStrength, fieldA * (0.22 + 0.9 * S.tmsGlow));
      gl.bindBuffer(gl.ARRAY_BUFFER, fieldBuf);
      gl.enableVertexAttribArray(pa.aP); gl.vertexAttribPointer(pa.aP, 3, gl.FLOAT, false, 40, 0);
      gl.enableVertexAttribArray(pa.aU); gl.vertexAttribPointer(pa.aU, 1, gl.FLOAT, false, 40, 12);
      gl.enableVertexAttribArray(pa.aPhase); gl.vertexAttribPointer(pa.aPhase, 1, gl.FLOAT, false, 40, 16);
      gl.drawArrays(gl.POINTS, 0, FIELD_K * FIELD_S);
      disableAttribs(progField);
      gl.enable(gl.DEPTH_TEST);
    }

    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);

    gl.useProgram(progPts.p);
    setCommonUniforms(progPts);
    gl.uniform1f(progPts.u.uPtScale, S.ptScale);
    bindAttribs(progPts);
    gl.drawArrays(gl.POINTS, 0, NV);
    disableAttribs(progPts);

    if (lineCount) {
      gl.useProgram(progLine.p);
      var u = progLine.u;
      gl.uniformMatrix4fv(u.uProj, false, S.proj);
      gl.uniformMatrix4fv(u.uView, false, S.view);
      gl.uniformMatrix4fv(u.uModel, false, S.model);
      gl.uniform1f(u.uT, S.t);
      var seeded = S.seedV >= 0 && S.seedMix > 0.05;
      var k = seeded && S.seedNet ? S.seedNet : S.focus;
      var c = NET[k].rgb;
      if (S.tmsLines) { gl.uniform3f(u.uCol, 1.0, 0.74, 0.40); gl.uniform1f(u.uStrength, 0.9 * S.tmsResp); }
      else {
        if (seeded) gl.uniform3f(u.uCol, 1.0, 0.78, 0.38);
        else gl.uniform3f(u.uCol, Math.min(1, c[0] / 255 + 0.35), Math.min(1, c[1] / 255 + 0.35), Math.min(1, c[2] / 255 + 0.35));
        gl.uniform1f(u.uStrength, seeded ? 0.85 * S.seedMix : 0.55 * focusW[k]);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      var st = 5 * 4;
      gl.enableVertexAttribArray(progLine.a.aP); gl.vertexAttribPointer(progLine.a.aP, 3, gl.FLOAT, false, st, 0);
      gl.enableVertexAttribArray(progLine.a.aU); gl.vertexAttribPointer(progLine.a.aU, 1, gl.FLOAT, false, st, 12);
      gl.enableVertexAttribArray(progLine.a.aPhase); gl.vertexAttribPointer(progLine.a.aPhase, 1, gl.FLOAT, false, st, 16);
      gl.drawArrays(gl.LINES, 0, lineCount);
      disableAttribs(progLine);
    }
    gl.depthMask(true);
  }

  function updateMarker() {
    if (!hud.marker) return;
    hud.marker.style.opacity = 0; return;   // the TMS coil now marks the hovered spot
    if (S.seedV < 0 || S.seedMix < 0.05) { hud.marker.style.opacity = 0; return; }
    var p = project(S.seedV);
    hud.marker.style.transform = 'translate(' + p.x.toFixed(1) + 'px,' + p.y.toFixed(1) + 'px)';
    hud.marker.style.opacity = p.front ? Math.min(1, S.seedMix * 1.4) : 0.25 * S.seedMix;
  }

  /* ------------------------------------------------------------------- TMS */
  var TMS_TRAIN = 2.0, TMS_GAP = 0.45, TMS_RESP = 7.0, TMS_EVERY = 30;
  var ringR = new Float32Array(3), ringA = new Float32Array(3);
  var tmsBtn = document.getElementById('hud-tms');
  function sstep(a, b, x) { var t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }
  function wrapAng(a) { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; }
  function respNet() { return lab[TMS.v] || 7; }
  // move the stimulation target (recompute the geodesic distances used by the hotspot and rings)
  function retarget(v) {
    TMS.v = v;
    if (TMS.distFrom === v) return;
    TMS.geodesic(v); TMS.distFrom = v;
    for (var i = 0; i < NV; i++) n2geo[2 * i + 1] = TMS.dist[i];
    gl.bindBuffer(gl.ARRAY_BUFFER, B_.aN2[0]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, n2geo);
  }
  function poseMix(v) {
    var p = TMS.poseFor(v), m = S.morph, a = p.pial, b = p.inf;
    var x = a.u[0] * (1 - m) + b.u[0] * m, y = a.u[1] * (1 - m) + b.u[1] * m, z = a.u[2] * (1 - m) + b.u[2] * m, l = Math.sqrt(x * x + y * y + z * z);
    return { u: [x / l, y / l, z / l], h: a.h * (1 - m) + b.h * m + 6 / R_MM };
  }
  function facingOf(u) { var mm = S.model; return mm ? mm[2] * u[0] + mm[6] * u[1] + mm[10] * u[2] : 0; }
  // where the coil should be: on the stimulated spot during TMS, under the pointer while hovering, else home
  function coilTarget() {
    if (S.tms.phase) return TMS.v;
    if (S.seedV >= 0 && S.seedMix > 0.05 && S.coilV >= 0) return S.coilV;
    return TMS.home;
  }
  function updateCoil(dt) {
    var g = poseMix(coilTarget());
    if (!S.coilU) { S.coilU = g.u; S.coilH = g.h; return; }
    var hovering = !S.tms.phase && S.seedV >= 0 && S.coilV >= 0 && S.seedMix > 0.05;
    var k = Math.min(1, dt * (hovering ? 22 : 8)), u = S.coilU;
    var x = u[0] + (g.u[0] - u[0]) * k, y = u[1] + (g.u[1] - u[1]) * k, z = u[2] + (g.u[2] - u[2]) * k, l = Math.sqrt(x * x + y * y + z * z) || 1;
    S.coilU = [x / l, y / l, z / l]; S.coilH += (g.h - S.coilH) * k;
  }
  function coilAxis() { return S.coilU || poseMix(TMS.home).u; }
  function coilFacing() { return facingOf(coilAxis()); }
  function coilMatrix() {
    var u = coilAxis(), h = S.coilU ? S.coilH : poseMix(TMS.home).h;
    // handle points backwards (posterior = +z here) and a little up, in the plane of the coil
    var hx = 0, hy = 0.35, hz = 1, d = hx * u[0] + hy * u[1] + hz * u[2];
    hx -= d * u[0]; hy -= d * u[1]; hz -= d * u[2];
    var hl = Math.sqrt(hx * hx + hy * hy + hz * hz);
    if (hl < 0.2) { hx = 1 - u[0] * u[0]; hy = -u[0] * u[1]; hz = -u[0] * u[2]; hl = Math.sqrt(hx * hx + hy * hy + hz * hz); }
    hx /= hl; hy /= hl; hz /= hl;
    var wx = hy * u[2] - hz * u[1], wy = hz * u[0] - hx * u[2], wz = hx * u[1] - hy * u[0];
    return new Float32Array([wx, wy, wz, 0, hx, hy, hz, 0, u[0], u[1], u[2], 0, u[0] * h, u[1] * h, u[2] * h, 1]);
  }
  function aimYaw(v) { var u = poseMix(v).u; return Math.atan2(-u[0], u[2]) + 0.3; } // target in view, slightly oblique

  // magnetic field lines: loops that leave one wing, pass through the head under the junction and
  // return through the other wing (coil frame), drawn with the travelling-pulse line shader
  var FIELD_K = 7, FIELD_S = 56, fieldBuf = gl.createBuffer(), fieldData = new Float32Array(FIELD_K * FIELD_S * 2 * 5);
  function buildField(M) {
    var mm = 1 / R_MM, c = 0.9 * 17 * mm, T = 7 * mm, o = 0;
    for (var k = 0; k < FIELD_K; k++) {
      var f = k / (FIELD_K - 1), y = (f - 0.5) * 1.4 * c;
      var a = c * (0.55 + 0.75 * (1 - Math.abs(2 * f - 1))), b = a * 1.15, ph = k * 0.37;
      for (var s2 = 0; s2 < FIELD_S; s2++) for (var w = 0; w < 2; w++) {
        var u = (s2 + w) / FIELD_S, th = Math.PI + u * 6.2832;
        var lx = a * Math.cos(th), ly = y, lz = 0.5 * T + b * Math.sin(th);
        fieldData[o++] = M[0] * lx + M[4] * ly + M[8] * lz + M[12];
        fieldData[o++] = M[1] * lx + M[5] * ly + M[9] * lz + M[13];
        fieldData[o++] = M[2] * lx + M[6] * ly + M[10] * lz + M[14];
        fieldData[o++] = u; fieldData[o++] = ph;
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, fieldBuf);
    gl.bufferData(gl.ARRAY_BUFFER, fieldData, gl.DYNAMIC_DRAW);
  }
  function fireAt(v) {           // click / tap: move the coil there and deliver a train (interrupts a running one)
    if (S.tms.phase === 2) endTms();
    S.coilV = v; retarget(v); S.tms.phase = 0;
    startTrain();
  }
  function farFromTarget(v) {    // more than ~15 mm from the stimulated spot
    var dx = P[3 * v] - P[3 * TMS.v], dy = P[3 * v + 1] - P[3 * TMS.v + 1], dz = P[3 * v + 2] - P[3 * TMS.v + 2];
    return dx * dx + dy * dy + dz * dz > Math.pow(15 / R_MM, 2);
  }
  function startTrain() {
    S.tms.phase = 2; S.tms.t0 = S.t;
    S.seedTarget = 0; S.seedUntil = 0;
    if (tmsBtn) { tmsBtn.classList.add('on'); tmsBtn.setAttribute('aria-pressed', 'true'); }
    updateHud(true);
  }
  function endTms() {
    var wasResp = S.tmsLines;
    S.tms.phase = 0; S.tms.last = S.t;
    if (wasResp) { S.hold = 0; S.focusT = 0; setFocus(ORDER[S.focusIdx], false); }
    S.tmsHot = S.tmsGlow = S.tmsResp = 0; ringA.fill(0);
    if (S.tmsLines) { S.tmsLines = false; buildLines(); }
    if (tmsBtn) { tmsBtn.classList.remove('on'); tmsBtn.setAttribute('aria-pressed', 'false'); }
    updateHud(true);
  }
  function updateTms(dt) {
    var T = S.tms;
    if (T.phase === 0) {
      // automatic trains (never under reduced motion): the first one a few seconds after load, then each
      // time the turning brain brings the target round to the viewing angle (about once a minute)
      if (!reduceMotion && !S.paused && !S.dragging && S.seedMix < 0.05) {
        if (T.first > 0 && S.t >= T.first) { T.first = 0; retarget(TMS.home); T.aimYaw = aimYaw(TMS.home); T.phase = 1; updateHud(true); }
        else if (S.t - T.last > TMS_EVERY && Math.abs(wrapAng(S.yaw - aimYaw(TMS.home))) < 0.06) { retarget(TMS.home); startTrain(); }
      }
    } else if (T.phase === 1) {
      if (!S.dragging) {
        var d = wrapAng(T.aimYaw - S.yaw);
        S.yaw += d * Math.min(1, dt * 2.6);
        if (Math.abs(d) < 0.03) startTrain();
      }
    }
    S.tmsHot = S.tmsGlow = S.tmsResp = 0; ringA.fill(0);
    if (T.phase !== 2) return;
    var tau = S.t - T.t0;
    // smooth envelope, no flashing at the pulse rate
    var env = sstep(0, 0.25, tau) * (1 - sstep(TMS_TRAIN - 0.2, TMS_TRAIN + 0.5, tau));
    S.tmsHot = 1.25 * env; S.tmsGlow = env;
    for (var r = 0; r < 3; r++) {            // a ring every 0.6 s, travelling ~57 mm/s along the cortex
      var age = tau - r * 0.6;
      if (age > 0 && age < 1.5) { ringR[r] = age * 0.62; ringA[r] = Math.pow(1 - age / 1.5, 1.5); }
    }
    var tr = tau - TMS_TRAIN - TMS_GAP;
    if (tr > 0 && !S.tmsLines) { S.tmsLines = true; setFocus(respNet(), false); S.hold = TMS_RESP + 1; buildLines(); updateHud(true); }
    if (tr > 0) S.tmsResp = sstep(0, 1.2, tr) * (1 - sstep(TMS_RESP - 1.5, TMS_RESP, tr));
    if (tr > TMS_RESP) endTms();
  }

  function tick(dt, now) {
    if (!S.paused) {
      S.t += dt;
      if (!S.dragging) S.yaw += S.auto * dt * (S.tms.phase ? 0.15 : 1);
    }
    if (!S.dragging) {
      S.yaw += S.vyaw; S.pitch += S.vpitch;
      S.vyaw *= 0.92; S.vpitch *= 0.92;
      S.pitch += (0.22 - S.pitch) * Math.min(1, dt * 0.5);
    }
    // morph (pial <-> inflated)
    if (Math.abs(S.morph - S.morphTarget) > 1e-3) {
      S.morph += (S.morphTarget - S.morph) * Math.min(1, dt * 3.2);
      buildLines();
    } else S.morph = S.morphTarget;
    // seed fade
    if (S.seedV >= 0 && now > S.seedUntil) S.seedTarget = 0;
    S.seedMix += (S.seedTarget - S.seedMix) * Math.min(1, dt * 4);
    if (S.seedTarget === 0 && S.seedMix < 0.01 && S.seedV >= 0) { S.seedV = -1; S.seedMix = 0; buildLines(); }

    updateTms(dt);
    updateCoil(dt);
    updateDynamics(dt);
    if (!S.paused) sampleTrace(dt);
    draw();
    updateMarker();
    drawTrace();
    updateHud(false);
  }
  function frame(now) {
    if (!S.running) return;
    var dt = S.last ? Math.min(0.05, (now - S.last) / 1000) : 0.016;
    S.last = now;
    tick(dt, now);
    requestAnimationFrame(frame);
  }
  function start() {
    if (S.running || !S.visible || document.hidden) return;
    S.running = true; S.last = 0;
    requestAnimationFrame(frame);
  }
  function stop() { S.running = false; }

  /* --------------------------------------------------------- interaction */
  var isFine = window.matchMedia && window.matchMedia('(pointer: fine)').matches;
  var lastPick = 0;
  canvas.addEventListener('pointerdown', function (e) {
    S.downT = performance.now(); S.downX = e.clientX; S.downY = e.clientY; S.moved = 0;
    if (e.pointerType === 'mouse') {
      S.dragging = true; S.px = e.clientX; S.py = e.clientY; hero.classList.remove('coil-cursor');
      try { canvas.setPointerCapture(e.pointerId); } catch (er) {}
      hero.classList.add('grabbing');
    }
  });
  canvas.addEventListener('pointermove', function (e) {
    var r = canvas.getBoundingClientRect();
    if (S.dragging) {
      var dx = e.clientX - S.px, dy = e.clientY - S.py;
      S.px = e.clientX; S.py = e.clientY; S.moved += Math.abs(dx) + Math.abs(dy);
      S.yaw += dx * 0.006; S.pitch = Math.max(-0.9, Math.min(0.9, S.pitch + dy * 0.004));
      S.vyaw = dx * 0.006 * 0.35; S.vpitch = dy * 0.004 * 0.35;
      return;
    }
    if (e.pointerType !== 'mouse') return;
    var now = performance.now();
    if (now - lastPick < 60) return;
    lastPick = now;
    var v = pick(e.clientX - r.left, e.clientY - r.top);
    hero.classList.toggle('over-brain', v >= 0);
    // after the train, moving to another spot ends the network response so the coil can follow at once
    if (v >= 0 && S.tms.phase === 2 && S.t - S.tms.t0 > TMS_TRAIN + TMS_GAP && farFromTarget(v)) endTms();
    var follow = false;
    if (v >= 0 && !S.tms.phase) {
      setSeed(v, false);
      if (facingOf(poseMix(v).u) > 0.3) { S.coilV = v; follow = true; }   // the coil follows the pointer
      if (!S.running) { draw(); updateMarker(); }
    }
    hero.classList.toggle('coil-cursor', follow);   // there the coil is the cursor; elsewhere a hand
  });
  function endDrag(e) {
    var r = canvas.getBoundingClientRect();
    var click = performance.now() - S.downT < 300 && Math.abs(e.clientX - S.downX) + Math.abs(e.clientY - S.downY) < 10;
    if (S.dragging) { S.dragging = false; hero.classList.remove('grabbing'); }
    if (click) {
      var v = pick(e.clientX - r.left, e.clientY - r.top);
      if (v >= 0) fireAt(v);
    }
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', function () { S.dragging = false; hero.classList.remove('grabbing'); });
  canvas.addEventListener('pointerleave', function () { hero.classList.remove('over-brain'); hero.classList.remove('coil-cursor'); });

  for (var ci = 0; ci < hud.chips.length; ci++) {
    hud.chips[ci].addEventListener('click', function () {
      S.seedTarget = 0; S.seedUntil = 0;
      if (S.tms.phase) endTms();
      setFocus(+this.getAttribute('data-net'), true);
      if (!S.running) draw();
    });
  }
  if (hud.inflate) hud.inflate.addEventListener('click', function () {
    S.morphTarget = S.morphTarget > 0.5 ? 0 : 1;
    this.setAttribute('aria-pressed', S.morphTarget > 0.5 ? 'true' : 'false');
    this.textContent = S.morphTarget > 0.5 ? 'Pial surface' : 'Inflate cortex';
  });
  if (hud.pause) {
    var setPauseLabel = function () {
      hud.pause.setAttribute('aria-pressed', S.paused ? 'true' : 'false');
      hud.pause.textContent = S.paused ? 'Play' : 'Pause';
    };
    setPauseLabel();
    hud.pause.addEventListener('click', function () { S.paused = !S.paused; setPauseLabel(); });
  }

  if (tmsBtn) tmsBtn.addEventListener('click', function () {
    if (S.tms.phase) return;
    if (S.paused) { S.paused = false; if (typeof setPauseLabel === 'function') setPauseLabel(); }
    S.seedTarget = 0; S.seedUntil = 0;
    retarget(TMS.home);
    S.tms.aimYaw = aimYaw(TMS.home);
    S.tms.phase = 1;
    updateHud(true);
    start();
  });

  /* ------------------------------------------------------------ lifecycle */
  resize();
  S.model = modelMat(S.yaw, S.pitch);
  updateDynamics(0);
  buildLines();
  // pre-fill the trace so it is not empty on load
  for (var pre = 0; pre < HIST; pre++) { S.t += 0.12; updateDynamics(0); sampleTrace(0.2); }
  S.tms.last = S.t; S.tms.first = S.t + 3;
  updateCoil(0);
  updateHud(true);
  draw();
  drawTrace();

  window.addEventListener('resize', function () { resize(); if (!S.running) draw(); });
  // web fonts change the text width: place the brain again once they have loaded
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { resize(); if (!S.running) draw(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (en) {
      S.visible = en[0].isIntersecting;
      if (S.visible) start(); else stop();
    }, { threshold: 0.02 }).observe(hero);
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else start(); });
  canvas.addEventListener('webglcontextlost', function (e) { e.preventDefault(); stop(); hero.classList.remove('webgl'); hero.classList.add('no-webgl'); });
  start();
  hero.classList.add('ready');

  // tiny debug hook for automated checks
  window.__brain = { tms: { start: startTrain, end: endTms, facing: coilFacing }, state: S, draw: draw, tick: function (dt, n) { for (var i = 0; i < (n || 1); i++) tick(dt, performance.now()); }, pick: pick, setSeed: setSeed, setFocus: setFocus,
    readCenter: function () {
      draw();
      var px = new Uint8Array(4 * 9), out = [];
      var cx = Math.round(canvas.width * (0.5 + S.ox / 2)), cy = Math.round(canvas.height * (0.5 + S.oy / 2));
      gl.readPixels(cx - 1, cy - 1, 3, 3, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (var i = 0; i < 9; i++) out.push([px[4 * i], px[4 * i + 1], px[4 * i + 2], px[4 * i + 3]]);
      return out;
    } };
})();
