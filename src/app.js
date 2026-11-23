(function () {
  'use strict';
  const C = Core; C.setCheckpoints(EPHEM_CHECKPOINTS);
  const $ = id => document.getElementById(id);
  const RAD = C.RADIUS, GM = C.GM, DAY = C.DAY, D2R = C.D2R, TAU = C.TAU;
  const fmt = (x, d) => isFinite(x) ? x.toLocaleString('en-US', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }) : '—';
  const utc = (t, secs) => { const d = new Date(C.msFromT(t)); if (isNaN(d)) return '—'; const s = d.toISOString(); return s.slice(0, 10) + ' ' + s.slice(11, secs ? 19 : 16) + ' UTC'; };
  const dur = s => { s = Math.abs(s); if (s < 120) return fmt(s) + ' s'; if (s < 7200) return fmt(s / 60, 1) + ' min'; if (s < 2 * DAY) return fmt(s / 3600, 1) + ' h'; return fmt(s / DAY, 2) + ' d'; };

  // ------------------------------------------------------------------ simulation state
  let sim, E0;
  function setSim(s) { sim = s; E0 = C.energy(sim); }
  setSim(C.stateAt(C.tFromMs(Date.now())));
  const WARPS = [[1, 'real time'], [60, '1 min/s'], [600, '10 min/s'], [3600, '1 h/s'], [21600, '6 h/s'], [86400, '1 day/s'], [432000, '5 days/s'], [2592000, '30 days/s'], [31557600, '1 year/s'], [315576000, '10 years/s']];
  let warpIdx = 4, playing = true, dir = 1, warpLimited = false;
  let spin = null, spinMode = 'lock';
  let plan = null, planBase = null, mission = null;
  const view = { focus: 'earth', az: -1.1, el: 1.05, dist: 1.3e6, distT: 1.3e6, frame: 'inertial', scale: 10, orbits: true, cones: false, tint: true, pin: true, rulers: true, axes: false, labels: true, marks: true, moons: true, belt: true, troj: true, outer: true, comets: true, helio: true, s0: true, s1: true, s2: true, s3: true, img: 'sat', clouds: true, lights: true, relief: true, borders: true, states: false, names: true, grat: false, rivers: false, air: false, volc: false, quake: false, plates: false, peaks: false, inset: 'spin', pan: [0, 0, 0] };
  let ghosts = [], ghostAng = null, turnRef = null;
  const curW = () => spin ? spin.W0 + spin.rate * (sim.t - spin.t0) : C.moonW(sim.t);
  function resetMarks() { ghosts = []; ghostAng = null; turnRef = { W: curW(), t: sim.t }; }

  // ------------------------------------------------------------------ procedural textures
  function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  function soft(ctx, x, y, rx, ry, rgb, a, hard) {
    ctx.save(); ctx.translate(x, y); ctx.scale(rx, ry);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(hard, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, 1, 0, TAU); ctx.fill(); ctx.restore();
  }
  const LAND = [
    [[-168,66],[-156,71],[-140,70],[-125,70],[-110,68],[-95,68],[-90,64],[-94,59],[-85,55],[-80,52],[-79,57],[-77,62],[-70,61],[-65,59],[-60,55],[-56,52],[-60,47],[-65,44],[-70,43],[-74,40],[-76,35],[-81,31],[-80,26],[-82,29],[-85,30],[-90,29],[-94,29],[-97,26],[-97,20],[-94,18],[-90,21],[-87,21],[-88,16],[-84,15],[-83,10],[-79,9],[-77,8],[-80,7],[-85,10],[-87,13],[-92,15],[-96,16],[-105,20],[-108,25],[-112,30],[-117,33],[-121,35],[-124,40],[-124,48],[-130,54],[-135,58],[-142,60],[-150,60],[-158,57],[-165,55],[-160,59],[-165,62]],
    [[-80,73],[-70,71],[-62,66],[-66,62],[-75,64],[-85,69]], [[-120,72],[-105,73],[-95,72],[-100,69],[-115,69]], [[-90,77],[-75,77],[-62,82],[-80,83],[-92,80]],
    [[-77,8],[-72,12],[-63,11],[-60,8],[-52,5],[-50,0],[-44,-2],[-37,-5],[-35,-8],[-39,-15],[-41,-22],[-48,-26],[-53,-33],[-58,-35],[-57,-38],[-62,-40],[-65,-45],[-68,-50],[-68,-54],[-72,-53],[-75,-48],[-73,-40],[-71,-30],[-70,-20],[-76,-14],[-81,-6],[-80,-2],[-78,2]],
    [[-17,15],[-17,21],[-13,27],[-10,30],[-6,35.5],[0,36],[10,37],[11,33],[20,32],[25,32],[32,31],[34,28],[36,22],[38,18],[43,12],[51,12],[48,5],[42,-1],[39,-6],[40,-15],[35,-20],[35,-25],[32,-29],[27,-34],[20,-35],[18,-32],[15,-25],[12,-17],[13,-10],[12,-5],[9,-1],[9,4],[5,5],[-4,5],[-8,4.5],[-13,8]],
    [[44,-25],[47,-25],[50,-16],[49,-12],[44,-17]],
    [[-9,37],[-9,43],[-2,43.5],[-1,46],[-4.5,48.5],[2,51],[5,53.5],[8,54],[8,57],[10.5,57.5],[12,54.5],[20,54.5],[21,57],[24,59.5],[30,60],[22,60.5],[21,63],[25,65.5],[22,66],[18,63],[17,60],[13,56],[11,59],[5,59],[5,62],[12,66],[15,69],[25,71],[31,70],[40,67],[44,66],[40,65],[35,64.5],[40,64],[44,68.5],[55,68.5],[60,69],[68,69],[73,71],[70,73],[80,73],[90,75.5],[105,77.5],[113,74],[130,71],[140,72.5],[160,70],[170,70],[180,69],[190,66],[187,64.5],[180,62.5],[170,60],[163,58],[162,55],[156,51],[155,57],[160,61],[155,59],[143,59],[135,54.5],[141,52],[140,48],[133,43],[128,40],[129,36],[126,34.5],[126,38],[122,40],[118,39],[122,37],[119,35],[122,31],[120,26],[114,22],[108,21.5],[106,19],[109,13],[105,9],[100,13],[99,9],[103,2],[101,3],[98,8],[97,16],[94,18],[91,22],[87,21],[80,15],[80,10],[77,8],[73,16],[72,21],[67,24],[62,25],[57,26],[56,27],[51,28],[48,30],[51,25],[55,24],[59,22.5],[55,17],[45,13],[43,13],[39,21],[35,28],[34,31],[36,36],[31,37],[27,37],[26,40],[29,41],[36,41.5],[41,41],[38,45],[33,46],[30,46],[28,42],[24,40.5],[23,38],[22,37],[19.5,41],[15,45],[13,45.5],[15,42],[18,40],[16,38],[12,42],[9,44],[4,43.5],[3,42],[0,39],[-2,37],[-5,36]],
    [[-5,50],[1,51],[1.5,53],[-2,56],[-2,58.5],[-6,58],[-5,54],[-3,53],[-5,52]], [[-10,52],[-6,52],[-6,55],[-10,54]], [[-24,65],[-14,65],[-15,66.5],[-22,66.5]],
    [[130,31],[131,34],[136,34],[140,35.5],[142,40],[141,45],[145,43.5],[141,41],[139,38],[136,36.5],[132,35],[130,33]],
    [[95,5.5],[104,-3],[106,-6],[102,-4],[97,2]], [[106,-6],[114,-7.5],[114,-8.5],[106,-7.5]], [[109,1],[117,7],[119,1],[116,-4],[110,-3]], [[119,-5],[120,1],[125,1],[122,-4]],
    [[131,-1],[141,-2.5],[147,-6],[150,-10],[143,-9],[138,-8],[132,-3]], [[120,18],[122,18],[126,8],[125,6],[122,10],[120,14]], [[80,9],[82,7],[80.5,6]], [[120,23],[121.5,25],[121,22]],
    [[114,-22],[114,-26],[115,-34],[119,-34.5],[124,-33],[129,-31.5],[134,-33],[138,-35],[140,-38],[146,-39],[150,-37],[153,-31],[153,-25],[146,-19],[145,-15],[142,-11],[141,-17],[136,-15],[136,-12],[131,-12],[129,-15],[125,-14],[122,-18]],
    [[145,-41],[148,-41],[147,-43.5],[146,-43.5]], [[173,-35],[176,-37.5],[178,-38],[176,-41],[174.5,-39.5]], [[172.5,-40.7],[174,-42],[171,-45],[169,-46.7],[166.5,-45.5],[170,-43]],
    [[-85,22],[-80,23],[-74,20],[-78,20]], [[-74,19],[-69,19.5],[-69,18],[-74,18]]
  ];
  const ICE = [
    [[-55,60],[-44,60],[-40,65],[-22,70],[-20,76],[-18,81],[-35,83.5],[-60,82],[-70,78],[-60,76],[-55,70],[-52,65]],
    [[-180,-78],[-150,-76],[-120,-73.5],[-100,-72],[-75,-72],[-62,-65],[-57,-63.5],[-60,-70],[-60,-75],[-40,-78],[-20,-74],[0,-70],[20,-70],[40,-68.5],[60,-67],[80,-67],[100,-66],[120,-66.5],[140,-66.5],[160,-70],[170,-72],[165,-78],[180,-78],[180,-90],[-180,-90]]
  ];
  function earthTexture() {
    const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const X = lon => (lon + 180) / 360 * W, Y = lat => (90 - lat) / 180 * H;
    const og = c.createLinearGradient(0, 0, 0, H); og.addColorStop(0, '#0a2748'); og.addColorStop(.5, '#0c3566'); og.addColorStop(1, '#0a2748'); c.fillStyle = og; c.fillRect(0, 0, W, H);
    const rnd = rng(11);
    for (let i = 0; i < 260; i++) soft(c, rnd() * W, rnd() * H, 40 + rnd() * 120, 16 + rnd() * 40, rnd() < .5 ? '20,80,130' : '4,22,50', .12, .1);
    const land = document.createElement('canvas'); land.width = W; land.height = H; const l = land.getContext('2d');
    const polys = (ctx, list) => { for (const off of [-360, 0, 360]) for (const p of list) { ctx.beginPath(); p.forEach((q, i) => i ? ctx.lineTo(X(q[0] + off), Y(q[1])) : ctx.moveTo(X(q[0] + off), Y(q[1]))); ctx.closePath(); ctx.fill(); } };
    l.fillStyle = '#fff'; polys(l, LAND); polys(l, ICE);
    l.globalCompositeOperation = 'source-in';
    const lg = l.createLinearGradient(0, 0, 0, H);
    [[90, '#e9eef0'], [74, '#cfd8d6'], [64, '#5b6c52'], [48, '#4c6a3a'], [34, '#857a4c'], [24, '#b29a63'], [12, '#4a6f33'], [0, '#2d5c2b'], [-14, '#56702f'], [-25, '#a3875a'], [-36, '#5d7038'], [-56, '#56653f'], [-63, '#dfe6e6'], [-90, '#f4f7f8']].forEach(s => lg.addColorStop((90 - s[0]) / 180, s[1]));
    l.fillStyle = lg; l.fillRect(0, 0, W, H);
    l.globalCompositeOperation = 'source-atop';
    [[10, 23, 30, 9, '196,168,112', .95], [47, 23, 9, 8, '196,168,112', .9], [-60, -5, 13, 9, '34,92,40', .9], [22, -1, 10, 7, '36,94,42', .9], [105, 14, 9, 9, '52,104,50', .8], [112, 28, 9, 7, '70,112,58', .7], [15, 50, 22, 7, '78,116,62', .8], [-85, 37, 9, 7, '70,112,58', .8], [133, -25, 13, 7, '176,116,78', .9], [88, 33, 12, 4, '170,160,140', .7], [100, 44, 12, 5, '176,152,106', .7], [-108, 38, 8, 9, '150,132,92', .7], [-70, -28, 3, 9, '160,138,100', .7], [60, 40, 9, 5, '168,146,100', .6], [100, 62, 40, 6, '66,96,62', .5], [-100, 58, 26, 6, '66,96,62', .5]]
      .forEach(d => { for (const off of [-360, 0, 360]) soft(l, X(d[0] + off), Y(d[1]), d[2] / 360 * W, d[3] / 180 * H, d[4], d[5], .35); });
    for (let i = 0; i < 9000; i++) { l.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; const s = 1 + rnd() * 5; l.fillRect(rnd() * W, rnd() * H, s * 1.6, s); }
    l.fillStyle = '#f1f5f6'; polys(l, ICE);
    c.drawImage(land, 0, 0);
    c.fillStyle = '#0c3566'; for (const off of [0]) { c.beginPath();[[49, 46], [53, 46], [54, 41], [54, 37], [50, 37], [49, 41], [47, 44]].forEach((q, i) => i ? c.lineTo(X(q[0]), Y(q[1])) : c.moveTo(X(q[0]), Y(q[1]))); c.fill(); }
    // soft cloud bands
    for (let i = 0; i < 520; i++) { const lat = (rnd() * 2 - 1) * 70, band = Math.abs(Math.abs(lat) - 48) < 16 || Math.abs(lat) < 9 ? 1 : .35; soft(c, rnd() * W, Y(lat), 14 + rnd() * 70, 4 + rnd() * 14, '255,255,255', .16 * band, .2); }
    return cv;
  }
  function moonTexture() {
    const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
    const X = lon => (lon + 180) / 360 * W, Y = lat => (90 - lat) / 180 * H, px = W / 360, rnd = rng(5);
    c.fillStyle = '#9b9892'; c.fillRect(0, 0, W, H);
    for (let i = 0; i < 700; i++) soft(c, rnd() * W, rnd() * H, 20 + rnd() * 90, 14 + rnd() * 50, rnd() < .5 ? '190,188,180' : '96,94,90', .10, .1);
    const el = (lon, lat, rx, ry, rgb, a, hard) => { const k = 1 / Math.max(.25, Math.cos(lat * D2R)); for (const off of [-360, 0, 360]) soft(c, X(lon + off), Y(lat), rx * px * k, ry * px, rgb, a, hard); };
    [[-170, -53, 36, 24, .22], [-16, 33, 19, 14, .7], [18, 28, 11, 10, .72], [31, 9, 13, 10, .72], [59, 17, 8, 6.5, .78], [51, -8, 9, 12, .66], [35, -15, 6, 6, .66], [-17, -21, 12, 10, .6], [-39, -24, 7, 7, .7], [-57, 20, 20, 28, .62], [-44, 4, 18, 14, .6], [0, 56, 28, 5, .5], [4, 13, 4, 4, .55], [-23, -10, 7, 5, .55], [-31, 7, 9, 7, .55], [-93, -19, 5, 5, .6], [87, -1, 5, 6, .6], [86, 13, 5, 4, .55], [93, -39, 10, 8, .4], [148, 27, 5, 4, .7], [129, -20, 2.5, 2.5, .8], [163, -34, 5, 4, .6], [-2, 2, 6, 5, .3]]
      .forEach(m => el(m[0], m[1], m[2], m[3], '52,52,58', m[4], .55));
    for (let i = 0; i < 4200; i++) {                                           // craters
      const lat = Math.asin(rnd() * 2 - 1) / D2R, lon = rnd() * 360 - 180, r = (0.12 + Math.pow(rnd(), 9) * 2.8) * px, k = 1 / Math.max(.25, Math.cos(lat * D2R));
      c.save(); c.translate(X(lon), Y(lat)); c.scale(k, 1);
      c.fillStyle = 'rgba(30,30,30,.13)'; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
      c.strokeStyle = 'rgba(235,232,225,.16)'; c.lineWidth = Math.max(.5, r * .16); c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke(); c.restore();
    }
    [[-11, -43, 1], [-20, 10, .6], [-38, 8, .4], [-47, 24, .45], [120, -5, .5], [-130, 30, .5]].forEach(q => {  // ray craters
      const k = 1 / Math.cos(q[1] * D2R); c.save(); c.translate(X(q[0]), Y(q[1])); c.scale(k, 1);
      for (let i = 0; i < 18; i++) { const a = rnd() * TAU, L = (50 + rnd() * 170) * q[2]; c.strokeStyle = 'rgba(240,238,230,.10)'; c.lineWidth = 2 + rnd() * 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * L, Math.sin(a) * L); c.stroke(); }
      c.restore(); el(q[0], q[1], 1.6 * q[2] + .6, 1.6 * q[2] + .6, '250,248,240', .8, .3);
    });
    return cv;
  }
  function glowTexture() {
    const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d'), g = c.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, 'rgba(255,244,214,1)'); g.addColorStop(.08, 'rgba(255,226,160,.85)'); g.addColorStop(.25, 'rgba(255,170,80,.22)'); g.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = g; c.fillRect(0, 0, 256, 256); return cv;
  }

  // ------------------------------------------------------------------ three.js scene
  const canvas = $('gl');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, logarithmicDepthBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setClearColor(0x03060a, 1);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(42, 1, 1, 1e13); cam.up.set(0, 0, 1);
  const icam = new THREE.PerspectiveCamera(0.72, 1, 500, 1e10); icam.up.set(0, 0, 1); icam.layers.set(1);

  const VERT = `
    #include <common>
    #include <logdepthbuf_pars_vertex>
    varying vec3 vN; varying vec3 vW;
    void main(){ vN = normalize(position); vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz - cameraPosition;
      gl_Position = projectionMatrix*viewMatrix*w;
      #include <logdepthbuf_vertex>
    }`;
  const ECL = `
    uniform vec3 uSun; uniform vec3 uOcc; uniform float uRs; uniform float uRo; uniform float uR; uniform mat3 uFrame; uniform sampler2D uTex;
    varying vec3 vN; varying vec3 vW;
    // fraction of the Sun's disc hidden by the occluder, seen from surface point P (km, body-centred)
    float eclipse(vec3 P){
      vec3 s = uSun - P, o = uOcc - P; float ds = length(s), dO = length(o);
      if (dot(s,o) < 0.0) return 0.0;
      float a = asin(clamp(uRs/ds,0.,1.)), b = asin(clamp(uRo/dO,0.,1.));
      float d = asin(clamp(length(cross(s,o))/(ds*dO),0.,1.));
      if (d >= a + b) return 0.0;
      if (d <= abs(a - b)) return b >= a ? 1.0 : (b*b)/(a*a);
      float x = (d*d + a*a - b*b)/(2.*d*a), y = (d*d + b*b - a*a)/(2.*d*b);
      float area = a*a*acos(clamp(x,-1.,1.)) + b*b*acos(clamp(y,-1.,1.)) - 0.5*sqrt(max(0.,(-d+a+b)*(d+a-b)*(d-a+b)*(d+a+b)));
      return clamp(area/(3.14159265*a*a),0.,1.);
    }
    vec2 lonlat(vec3 bf){ return vec2(atan(bf.y,bf.x)/6.28318530718 + 0.5, asin(clamp(bf.z,-1.,1.))/3.14159265359 + 0.5); }`;
  const FRAG_MOON = `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    ${ECL}
    uniform vec3 uEarthDir; uniform float uEarthshine; uniform float uTint; uniform float uMark; uniform float uGain;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 n = normalize(vN), bf = n*uFrame; vec3 alb = texture2D(uTex, lonlat(bf)).rgb;
      float ndl = dot(n, normalize(uSun - n*uR));
      float lit = pow(max(ndl,0.),0.62)*smoothstep(0.0,0.03,ndl);
      float f = eclipse(n*uR);
      vec3 light = vec3(1.22,1.19,1.14)*(1.0-f) + vec3(0.36,0.075,0.03)*smoothstep(0.86,1.0,f);
      vec3 col = alb*lit*light*uGain;
      col += alb*uGain*uEarthshine*max(dot(n,uEarthDir),0.)*vec3(0.55,0.66,0.85);
      col += uTint*alb*mix(vec3(0.52,0.10,0.34), vec3(0.08,0.40,0.48), smoothstep(-0.012,0.012,bf.x));
      float ang = acos(clamp(bf.x,-1.,1.));
      col += uMark*vec3(0.35,0.95,1.0)*((1.0-smoothstep(0.,0.012,abs(ang-0.09))) + (1.0-smoothstep(0.008,0.016,ang)))*0.8;
      gl_FragColor = vec4(col,1.0);
    }`;
  const FRAG_EARTH = `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    ${ECL}
    uniform vec3 uSite; uniform float uSiteOn; uniform sampler2D uDayE; uniform sampler2D uNight; uniform sampler2D uBRC; uniform sampler2D uNrm;
    uniform float uSplit; uniform float uPinR; uniform float uCloud; uniform float uReal; uniform vec4 uHas; uniform vec4 uOpt; uniform vec3 uPin;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 n = normalize(vN), bf = n*uFrame;
      vec2 uvA = lonlat(bf), uvB = vec2(fract(uvA.x + 0.5) - 0.5, uvA.y), uv = fwidth(uvA.x) < fwidth(uvB.x) + 1e-6 ? uvA : uvB;
      vec3 alb = uSplit > 0.5 ? (uvA.x < 0.5 ? texture2D(uTex, vec2(uvA.x*2.0, uvA.y)).rgb : texture2D(uDayE, vec2(uvA.x*2.0 - 1.0, uvA.y)).rgb) : texture2D(uTex, uv).rgb;
      vec3 brc = uHas.y > 0.5 ? texture2D(uBRC, uv).rgb : vec3(0.0, step(alb.b, alb.r*1.6), 0.0);
      float cloud = uHas.y*uOpt.x*smoothstep(0.10, 0.80, texture2D(uBRC, uv + vec2(uCloud, 0.0)).b);
      vec3 L = normalize(uSun), V = normalize(-vW), nn = n;
      if (uHas.z*uOpt.z > 0.5) { vec3 t = texture2D(uNrm, uv).rgb - 0.5; vec3 E = normalize(cross(uFrame[2], n)); nn = normalize(n + (E*t.x - cross(n, E)*t.y)*2.4*brc.g); }
      float ndl0 = dot(n,L), ndl = mix(ndl0, dot(nn,L), 0.85);
      float day = smoothstep(-0.10,0.14,ndl0), sunv = 1.0 - eclipse(n*uR), ocean = 1.0 - brc.g;
      float spec = pow(max(dot(n,normalize(L+V)),0.),90.)*ocean*0.55*(1.0-cloud);
      vec3 surf = alb*(0.05 + (1.2 + 0.18*uReal)*max(ndl,0.)) + vec3(1.,0.95,0.85)*spec;
      surf = mix(surf, vec3(0.07 + 1.12*max(ndl0,0.)), cloud*0.88);
      vec3 col = surf*day*sunv;
      col += vec3(0.9,0.45,0.2)*alb*0.22*smoothstep(-0.1,0.02,ndl0)*(1.0-smoothstep(0.02,0.25,ndl0))*sunv;
      if (uHas.x > 0.5) { vec3 nl = texture2D(uNight, uv).rgb; float li = smoothstep(0.10,0.55,dot(nl,vec3(0.4,0.45,0.15))); col += (vec3(1.0,0.80,0.52)*li*1.5*uOpt.y + nl*0.10)*(1.0-day)*(1.0-0.7*cloud); }
      else col += alb*vec3(0.5,0.62,1.0)*0.022;
      float rim = pow(1.0 - max(dot(n,V),0.),3.0);
      col += vec3(0.22,0.48,1.0)*rim*(0.06 + 0.8*day*sunv);
      float ang = acos(clamp(dot(bf,uSite),-1.,1.));
      col += uSiteOn*vec3(0.4,0.95,1.0)*((1.0-smoothstep(0.,0.004,abs(ang-0.03))) + (1.0-smoothstep(0.003,0.007,ang)));
      if (uPinR > 0.0) { float pa = acos(clamp(dot(bf,uPin),-1.,1.)); col += vec3(1.0,0.72,0.25)*((1.0-smoothstep(0.,uPinR*0.16,abs(pa-uPinR))) + (1.0-smoothstep(uPinR*0.10,uPinR*0.22,pa))); }
      gl_FragColor = vec4(col,1.0);
    }`;
  const FRAG_ATM = `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform vec3 uSun; varying vec3 vN; varying vec3 vW;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 n = normalize(vN), V = normalize(-vW); float g = abs(dot(n,V));
      float a = pow(smoothstep(0.0,0.26,g),2.0)*smoothstep(-0.25,0.3,dot(n,normalize(uSun)));
      gl_FragColor = vec4(vec3(0.25,0.52,1.0)*a*0.55, 1.0);
    }`;
  const mkTex = cv => { const t = new THREE.CanvasTexture(cv); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.wrapS = THREE.RepeatWrapping; return t; };
  const bodyUniforms = (tex, R, Ro) => ({ uSun: { value: new THREE.Vector3() }, uOcc: { value: new THREE.Vector3() }, uRs: { value: RAD[0] }, uRo: { value: Ro }, uR: { value: R }, uFrame: { value: new THREE.Matrix3() }, uTex: { value: tex } });
  const sphere = new THREE.SphereGeometry(1, 128, 64);
  const uMoon = Object.assign(bodyUniforms(mkTex(moonTexture()), RAD[2], RAD[1] * C.ATM), { uEarthDir: { value: new THREE.Vector3() }, uEarthshine: { value: 0 }, uTint: { value: 0 }, uMark: { value: 0 }, uGain: { value: 1 } });
  const uEarth = Object.assign(bodyUniforms(mkTex(earthTexture()), RAD[1], RAD[2]), { uSite: { value: new THREE.Vector3(1, 0, 0) }, uSiteOn: { value: 0 }, uDayE: { value: null }, uNight: { value: null }, uBRC: { value: null }, uNrm: { value: null }, uSplit: { value: 0 }, uPinR: { value: 0 }, uCloud: { value: 0 }, uReal: { value: 0 }, uHas: { value: new THREE.Vector4(0, 0, 0, 0) }, uOpt: { value: new THREE.Vector4(1, 1, 1, 0) }, uPin: { value: new THREE.Vector3(1, 0, 0) } });
  const mSun = new THREE.Mesh(sphere, new THREE.MeshBasicMaterial({ color: 0xfff1cc }));
  const mEarth = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ uniforms: uEarth, vertexShader: VERT, fragmentShader: FRAG_EARTH, extensions: { derivatives: true } }));
  const mMoon = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ uniforms: uMoon, vertexShader: VERT, fragmentShader: FRAG_MOON }));
  const uAtm = { uSun: uEarth.uSun };
  const mAtm = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ uniforms: uAtm, vertexShader: VERT, fragmentShader: FRAG_ATM, side: THREE.BackSide, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(glowTexture()), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
  [mSun, mEarth, mMoon].forEach(m => { m.layers.enable(1); m.frustumCulled = false; });
  scene.add(mSun, mEarth, mMoon, mAtm, glow);
  // stars
  (function () {
    const n = 5200, p = new Float32Array(n * 3), col = new Float32Array(n * 3), r = rng(3);
    for (let i = 0; i < n; i++) {
      const z = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - z * z), b = Math.pow(r(), 3.2) * .9 + .12, w = r();
      p[3 * i] = s * Math.cos(a); p[3 * i + 1] = s * Math.sin(a); p[3 * i + 2] = z;
      col[3 * i] = b * (.8 + .2 * w); col[3 * i + 1] = b * .88; col[3 * i + 2] = b * (1 - .25 * w);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: 1.7, sizeAttenuation: false, vertexColors: true, depthWrite: false, transparent: true }));
    pts.frustumCulled = false; pts.scale.setScalar(2e12); scene.add(pts); scene.userData.stars = pts;
  })();
  // lines
  function mkLine(n, color, opacity) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); l.frustumCulled = false; scene.add(l); return l;
  }
  let O = [0, 0, 0];
  function setLine(l, pts) {
    const a = l.geometry.attributes.position, arr = a.array, n = Math.min(pts.length, arr.length / 3);
    for (let i = 0; i < n; i++) { const q = pts[i]; arr[3 * i] = q[0] - O[0]; arr[3 * i + 1] = q[1] - O[1]; arr[3 * i + 2] = q[2] - O[2]; }
    a.needsUpdate = true; l.geometry.setDrawRange(0, n);
  }
  const lMoonOrbit = mkLine(513, 0xb9c4cc, .55), lEarthOrbit = mkLine(513, 0x5f9be0, .5), lPath = mkLine(4000, 0x8fe0f0, .95);
  const lRuler = mkLine(2, 0xf2bb62, .7), lPin = mkLine(2, 0x8fe0f0, 1), lAxE = mkLine(2, 0x9cc8ff, .8), lAxM = mkLine(2, 0xd9d6cf, .8);
  function mkSeg(n, color, opacity) { const l = mkLine(n, color, opacity); scene.remove(l); const s = new THREE.LineSegments(l.geometry, l.material); s.frustumCulled = false; scene.add(s); return s; }
  const lStar = mkLine(2, 0xffffff, .95), gPin = mkSeg(32, 0x8fe0f0, .75), gStar = mkSeg(32, 0xffffff, .4);
  // shadow cones
  function mkCone(color, opacity) {
    const S = 64, g = new THREE.BufferGeometry(), idx = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((S + 1) * 6), 3));
    for (let i = 0; i < S; i++) { const a = 2 * i, b = 2 * i + 1, c = 2 * i + 2, d = 2 * i + 3; idx.push(a, b, c, b, d, c); }
    g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.frustumCulled = false; m.userData.S = S; scene.add(m); return m;
  }
  const ZAX = new THREE.Vector3(0, 0, 1), tmpV = new THREE.Vector3();
  function setCone(m, base, axis, r0, r1, L) {
    const S = m.userData.S, arr = m.geometry.attributes.position.array;
    for (let i = 0; i <= S; i++) { const a = i / S * TAU, c = Math.cos(a), s = Math.sin(a); arr.set([r0 * c, r0 * s, 0, r1 * c, r1 * s, L], i * 6); }
    m.geometry.attributes.position.needsUpdate = true;
    m.position.set(base[0] - O[0], base[1] - O[1], base[2] - O[2]); m.quaternion.setFromUnitVectors(ZAX, tmpV.set(axis[0], axis[1], axis[2]));
  }
  const cEU = mkCone(0xff5a30, .09), cEP = mkCone(0x86a8d8, .028), cMU = mkCone(0xff5a30, .14), cMP = mkCone(0x86a8d8, .028);

  // ------------------------------------------------------------------ labels
  const LB = {};
  function mkLabel(id, cls, text, onClick) {
    const d = document.createElement('div'); d.className = 'lb ' + cls; d.innerHTML = '<i></i><span></span>'; d.firstChild.nextSibling.textContent = text;
    if (onClick) d.addEventListener('click', onClick); $('labels').appendChild(d); LB[id] = d; return d;
  }
  mkLabel('sun', 'sun', 'Sun', () => setFocus('sun', true)); mkLabel('earth', 'earth', 'Earth', () => setFocus('earth', true)); mkLabel('moon', 'moon', 'Moon', () => setFocus('moon', true));
  mkLabel('ship', 'ship', 'Ship', () => setFocus('ship', true)); mkLabel('pin', 'note', 'near-side centre'); mkLabel('star', 'note', 'to a fixed star'); LB.star.style.color = '#fff'; mkLabel('site', 'note', 'launch site'); mkLabel('rule', 'rule', '');
  let W = 1, H = 1, shiftX = 0, insetBox = null;
  const blocked = (x, y) => insetBox && x > insetBox.left - 150 && y < insetBox.bottom + 70 && y > insetBox.top - 30 && W > 820;
  function place(id, world, show, bigPx) {
    const d = LB[id]; if (!show) { d.style.display = 'none'; return; }
    tmpV.set(world[0] - O[0], world[1] - O[1], world[2] - O[2]).project(cam);
    if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.2 || Math.abs(tmpV.y) > 1.2) { d.style.display = 'none'; return; }
    const x = (tmpV.x + 1) / 2 * W, y = (1 - tmpV.y) / 2 * H, big = bigPx > 13; if (blocked(x, y)) { d.style.display = 'none'; return; }
    d.style.display = '';
    d.classList.toggle('big', big); d.style.transform = `translate(${(x + (big ? bigPx * .72 : 0)).toFixed(1)}px,${(y - (big ? bigPx * .72 : 0)).toFixed(1)}px)`;
  }

  // ------------------------------------------------------------------ camera + input
  const BN = ['Sun', 'Earth', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto'];
  const bodyIdx = {}; BN.forEach((n, i) => { bodyIdx[n.toLowerCase()] = i; });
  const DEF_DIST = [4.2e8, 1.2e6, 0, 2.6e4, 6.5e4, 6e4, 5.2e6, 3.4e6, 1.6e6, 1.3e6, 1.7e5];
  const rScale = i => (i === 1 || i === 2) ? view.scale : 1;
  function shipPos() {
    if (sim.ship) return C.pos(sim, C.SHIP);
    if (mission && mission.phase === 'countdown') return C.add(C.pos(sim, 1), C.mul(C.sitePos(sim.t, plan.site.lat, plan.site.lon), RAD[1] * view.scale));
    return null;
  }
  function focusInfo() {
    const f = view.focus;
    if (f === 'ship') { const p = shipPos(); if (p) return { p, min: 150 }; }
    if (f in bodyIdx) { const i = bodyIdx[f]; return { p: C.pos(sim, i), min: RAD[i] * rScale(i) * (i === 0 ? 1.25 : i === 1 ? 1.02 : 1.06) }; }
    return extraFocus(f) || { p: C.pos(sim, 1), min: RAD[1] * view.scale * 1.25 };
  }
  const focusPos = () => focusInfo().p, minDist = () => focusInfo().min;
  function setFocus(f, user, dist) {
    if (f === 'ship' && !shipPos()) { say('There is no ship yet. Open the Mission tab and plot a course first.'); return; }
    const old = C.add(focusPos(), view.pan); view.focus = f; const fi = focusInfo(); view.pan = C.sub(old, fi.p);
    if (user && mission) mission.auto = false;
    let def;
    if (f === 'earth') def = (view.distT > 3e6 || view.distT < RAD[1] * view.scale * 1.3) ? 1.2e6 : view.distT;
    else if (f === 'moon') def = RAD[2] * view.scale * 7; else if (f === 'ship') def = 3e4; else if (f in bodyIdx) def = DEF_DIST[bodyIdx[f]]; else def = fi.def || 1e6;
    view.distT = dist || def;
    document.querySelectorAll('#focusRow [data-focus]').forEach(b => b.classList.toggle('on', b.dataset.focus === f));
    $('goto').value = f in bodyIdx ? f : '';
  }
  const sph = (az, el) => [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
  function camBasis() {
    if (view.frame === 'earth') return C.earthFrame(sim.t);
    if (view.frame === 'rotating') { const m = C.rel(sim, 2, 1), a = Math.atan2(m[1], m[0]); return [[Math.cos(a), Math.sin(a), 0], [-Math.sin(a), Math.cos(a), 0], [0, 0, 1]]; }
    return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  }
  const focusR = () => view.focus in bodyIdx ? RAD[bodyIdx[view.focus]] * rScale(bodyIdx[view.focus]) : 0;
  const ptrs = new Map(); let pinch = 0;
  canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); ptrs.set(e.pointerId, [e.clientX, e.clientY]); pinch = 0; });
  canvas.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    if (ptrs.size === 1) { const R = focusR(), g = R ? Math.max(0.004, Math.min(1, (view.dist - R) / R * 0.8)) : 1; view.az -= (e.clientX - p[0]) * 0.006 * g; view.el = Math.max(-1.56, Math.min(1.56, view.el + (e.clientY - p[1]) * 0.006 * g)); }
    ptrs.set(e.pointerId, [e.clientX, e.clientY]);
    if (ptrs.size === 2) { const v = [...ptrs.values()], d = Math.hypot(v[0][0] - v[1][0], v[0][1] - v[1][1]); if (pinch) zoom(pinch / d); pinch = d; }
  });
  const up = e => { ptrs.delete(e.pointerId); pinch = 0; };
  canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(e.deltaY * (e.deltaMode ? 0.05 : 0.0014))); }, { passive: false });
  function zoom(k) { const R = focusR(); view.distT = Math.min(7e10, R + Math.max(minDist() - R, (view.distT - R) * k)); }
  function resize() {
    W = window.innerWidth; H = window.innerHeight; renderer.setSize(W, H, false); cam.aspect = W / H;
    shiftX = W > 820 && !$('panel').classList.contains('shut') ? 170 : 0;
    cam.setViewOffset(W, H, -shiftX, 0, W, H); cam.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);

  // ------------------------------------------------------------------ time control
  function refreshWarp() {
    $('warpLbl').textContent = (dir < 0 ? '−' : '') + WARPS[warpIdx][1]; $('bPlay').textContent = playing ? 'Pause' : 'Play'; $('bRev').classList.toggle('on', dir < 0);
  }
  function setWarp(i, user) { warpIdx = Math.max(0, Math.min(WARPS.length - 1, i)); if (user && mission) mission.auto = false; refreshWarp(); }
  $('bSlow').onclick = () => setWarp(warpIdx - 1, true); $('bFast').onclick = () => setWarp(warpIdx + 1, true);
  $('bPlay').onclick = () => { playing = !playing; refreshWarp(); };
  $('bRev').onclick = () => { if (mission) { say('Time only runs forward while a mission is active. Clear the mission to reverse.'); return; } dir = -dir; refreshWarp(); };
  $('bNow').onclick = () => jumpTo(C.tFromMs(Date.now()));
  $('bGo').onclick = () => { const v = $('dateIn').value; if (!v) return; const ms = Date.parse(v + (v.length <= 16 ? ':00' : '') + 'Z'); if (!isNaN(ms)) jumpTo(C.tFromMs(ms)); };
  function jumpTo(t, keepMission) {
    if (!keepMission) clearMission(true);
    setSim(C.stateAt(t)); if (spin) spin = { t0: sim.t, W0: C.moonW(sim.t), rate: spin.rate }; resetMarks();
    if (!C.inRange(t)) say('That date is outside 1900–2100, where the built-in JPL reference states end. The orbit is extrapolated from the nearest one and slowly loses accuracy.');
  }
  function setSpin(mode) {
    spinMode = mode; spin = mode === 'lock' ? null : { t0: sim.t, W0: spin ? spin.W0 + spin.rate * (sim.t - spin.t0) : C.moonW(sim.t), rate: mode === 'none' ? 0 : 2 * C.MOON_SPIN_RATE }; resetMarks();
    document.querySelectorAll('#spinSeg button, .spinBtn').forEach(b => b.classList.toggle('on', b.dataset.v === mode));
  }

  // ------------------------------------------------------------------ mission
  const SITES = [['Kennedy Space Center, USA', 28.57, -80.65], ['Starbase, Texas, USA', 26.0, -97.16], ['Kourou, French Guiana', 5.24, -52.77], ['Baikonur, Kazakhstan', 45.96, 63.31], ['Wenchang, China', 19.61, 110.95], ['Tanegashima, Japan', 30.4, 130.97], ['Sriharikota, India', 13.72, 80.23], ['Mahia, New Zealand', -39.26, 177.86], ['Custom coordinates', 0, 0]];
  SITES.forEach((s, i) => { const o = document.createElement('option'); o.value = i; o.textContent = s[0]; $('site').appendChild(o); });
  const syncSite = () => { const s = SITES[+$('site').value]; if (s[0] !== 'Custom coordinates') { $('lat').value = s[1]; $('lon').value = s[2]; } };
  $('site').onchange = syncSite; syncSite();
  $('lat').oninput = $('lon').oninput = () => { $('site').value = SITES.length - 1; };
  let capture = true;
  function doPlan() {
    const lat = Math.max(-80, Math.min(80, +$('lat').value || 0)), lon = +$('lon').value || 0;
    const site = { name: SITES[+$('site').value][0], lat, lon };
    clearMission(true); planBase = C.clone(sim); planBase.ship = false;
    const p = C.planTransfer(planBase, site, { capture, peri: Math.max(20, +$('peri').value || 110), extra: Math.max(5, Math.min(80, +$('extra').value || 12)) / 1000 });
    if (!p.path) { $('planOut').innerHTML = `<p class="warn">${p.reason}</p>`; return null; }
    plan = p; $('bFly').hidden = false; $('bClear').hidden = false;
    const dvTot = p.dvTLI + (p.capture ? p.dvLOI : 0), ratio = Math.exp(dvTot / (9.80665e-3 * 450));
    $('planOut').innerHTML = (p.ok ? '' : '<p class="warn">The solver did not fully converge for this window; the path shown is its closest attempt. Try a different time.</p>') +
      `<table class="kv"><tr><td>Liftoff</td><td>${utc(p.tLaunch, true)}</td></tr>
      <tr><td>Heading at liftoff</td><td>${fmt(p.az / D2R, 1)}° east of north</td></tr>
      <tr><td>Parking orbit</td><td>${fmt(p.alt)} km, tilted ${fmt(p.inc / D2R, 1)}°</td></tr>
      <tr><td>Coast before the burn</td><td>${dur(p.tTLI - p.tLaunch)}</td></tr>
      <tr><td>Burn 1, toward the Moon</td><td>+${fmt(p.dvTLI * 1000)} m/s</td></tr>
      <tr><td>Flight time</td><td>${dur(p.tPeri - p.tTLI)}</td></tr>
      <tr><td>Closest pass</td><td>${fmt(p.rPeri - RAD[2])} km up, ${fmt(p.vPeri, 2)} km/s</td></tr>
      ${p.capture ? `<tr><td>Burn 2, into lunar orbit</td><td>−${fmt(p.dvLOI * 1000)} m/s</td></tr>` : ''}
      <tr><td>Total Δv after reaching orbit</td><td>${fmt(dvTot * 1000)} m/s</td></tr>
      <tr><td>Fuelled / dry mass (I<sub>sp</sub> 450 s)</td><td>${fmt(ratio, 2)} : 1</td></tr></table>
      <p class="note">The climb from the pad to the parking orbit is not simulated: at liftoff the ship is placed in orbit directly above the site.</p>`;
    view.cones = false; $('oCones').checked = false;
    say(`Course plotted from <b>${site.name}</b>: liftoff ${utc(p.tLaunch)}, ${dur(p.tPeri - p.tTLI)} to the Moon, ${fmt(dvTot * 1000)} m/s of Δv. Press <b>Fly it</b> in the Mission tab.`);
    return p;
  }
  function fly() {
    if (!plan) return;
    setSim(C.clone(planBase)); C.advance(sim, plan.tLaunch - 40); dir = 1;
    mission = { phase: 'countdown', auto: true, dv: 0, prevD: Infinity, near: false };
    setScale(1); view.tint = false; $('oTint').checked = false; check('oMarks', 'marks', false); if (view.inset === 'spin') view.inset = 'moon';
    setFocus('ship', false, 4.2e4); view.el = 0.6; setWarp(1); playing = true; refreshWarp();
    say('Counting down. Liftoff in 40 seconds of simulated time.');
  }
  function clearMission(quiet) {
    mission = null; plan = null; if (sim) sim.ship = false; $('bFly').hidden = true; $('bClear').hidden = true; $('planOut').innerHTML = ''; $('kvShip').innerHTML = '';
    if (view.focus === 'ship') setFocus('earth'); if (!quiet) say('Mission cleared.');
  }
  $('bPlan').onclick = doPlan; $('bFly').onclick = fly; $('bClear').onclick = () => clearMission();
  function missionStep() {                    // called after every integrator step while coasting
    if (!mission || !sim.ship) return false;
    const dM = C.len(C.rel(sim, C.SHIP, 2)), dE = C.len(C.rel(sim, C.SHIP, 1));
    if (dM < RAD[2] || dE < RAD[1]) { mission.phase = 'impact'; sim.ship = false; say(`The ship hit the ${dM < RAD[2] ? 'Moon' : 'Earth'}.`); return true; }
    if (mission.phase === 'coast') {
      if (dM > mission.prevD && mission.prevD < 30000) {
        if (plan.capture) { const dv = C.circularize(sim, 2); mission.dv += dv; mission.phase = 'orbit'; say(`Burn 2 complete: slowed by <b>${fmt(dv * 1000)} m/s</b>. The ship is now in a ${fmt(dM - RAD[2])} km lunar orbit.`); }
        else { mission.phase = 'flyby'; say(`Closest pass: <b>${fmt(dM - RAD[2])} km</b> above the Moon. Watch how the Moon bends the path.`); }
        if (mission.auto) setWarp(2);
        return true;
      }
      mission.prevD = dM;
    }
    return false;
  }
  function simAdvance(tTarget) {
    let budget = 7000; warpLimited = false;
    while ((tTarget - sim.t) * dir > 1e-6 && budget > 0) {
      let tNext = tTarget;
      if (mission && mission.phase === 'countdown') tNext = Math.min(tNext, plan.tLaunch);
      else if (mission && mission.phase === 'parking') tNext = Math.min(tNext, plan.tTLI);
      budget -= C.advance(sim, tNext, { maxSteps: budget, dtMax: WARPS[warpIdx][0] > 2.6e7 * 5 ? 3600 : WARPS[warpIdx][0] > 2.6e6 ? 900 : 120, onStep: mission && sim.ship ? missionStep : null });
      if (mission && mission.phase === 'countdown' && sim.t >= plan.tLaunch - 1e-6) {
        C.placeShip(sim, C.parkingState(sim, plan.site, plan.alt, plan.inc)); mission.phase = 'parking';
        say(`Liftoff from ${plan.site.name}. In a ${fmt(plan.alt)} km parking orbit at 7.79 km/s, waiting for the burn point.`);
      } else if (mission && mission.phase === 'parking' && sim.t >= plan.tTLI - 1e-6) {
        C.burnPrograde(sim, 1, plan.dvTLI); mission.dv += plan.dvTLI; mission.phase = 'coast';
        say(`Burn 1 complete: <b>+${fmt(plan.dvTLI * 1000)} m/s</b>. Coasting to the Moon, engines off.`);
        if (mission.auto) { setWarp(3); setFocus('earth', false, 1.05e6); mission.auto = true; }
      }
    }
    if (budget <= 0) warpLimited = true;
    if (mission && mission.auto && mission.phase === 'coast' && !mission.near && C.len(C.rel(sim, C.SHIP, 2)) < 45000) { mission.near = true; setWarp(2); setFocus('moon', false, 2.6e4); mission.auto = true; }
  }

  // ------------------------------------------------------------------ guide
  function setScale(v) { view.scale = v; $('scale').value = v; $('scaleLbl').textContent = '×' + v; view.distT = Math.max(view.distT, minDist()); }
  function nextEclipse(kind) {
    let s = sim, e = null;
    for (let i = 0; i < 8; i++) { e = C.findEclipse(s, kind, 420); if (!e) return null; if (e.type !== 'Penumbral' && !(kind === 'solar' && e.type === 'Partial')) return e; s = C.stateAt(e.t + 3 * DAY); }
    return e;
  }
  const check = (id, key, v) => { view[key] = v; $(id).checked = v; };
  const LESSONS = [
    { id: 'lock', title: 'One face, always', tag: 'tidal lock',
      html: `<p>Facing Earth the whole way round <i>is</i> a spin. Walk a circle around a chair while always facing it: by the time you are back, you have faced every wall of the room once. You turned a full circle without ever turning away from the chair.</p><p><b>Small window:</b> the camera hovers over the Moon's north pole and never turns, so the stars stay still. Watch the craters and the <span class="c-near">cyan</span> and <span class="c-far">magenta</span> halves rotate beneath it. The counter shows how far the Moon has turned.</p><p><b>Main view:</b> every white line points at the same distant star. The cyan pin is stuck in the Moon's surface. It swings past the star line once per orbit, and a mark is left every eighth of the way round so you can compare them.</p><p>Now break the lock. With <b>No spin</b> the pin stays parallel to the star line, and Earth gets to see every side:</p><div class="seg"><button class="spinBtn on" data-v="lock">Locked</button><button class="spinBtn" data-v="none">No spin</button><button class="spinBtn" data-v="double">2× spin</button></div>`,
      run() { setScale(12); setFocus('earth', false, 1.3e6); view.el = 1.05; view.frame = 'inertial'; check('oTint', 'tint', true); check('oPin', 'pin', true); check('oCones', 'cones', false); check('oMarks', 'marks', true); setWarp(5); view.inset = 'spin'; setSpin('lock'); } },
    { id: 'phases', title: 'Phases', tag: 'sunlight',
      html: `<p>The Sun always lights half of the Moon. A phase is how much of that lit half is turned toward us. Compare the main view with the small window, which shows the Moon as it looks from Earth at this moment.</p><p>The faint glow on the dark part is earthshine: sunlight bounced off Earth. Press ⇄ on the small window to stand on the Moon and watch Earth run through the opposite phases.</p>`,
      run() { check('oMarks', 'marks', false); setSpin('lock'); setScale(12); setFocus('earth', false, 1.3e6); view.el = 1.2; check('oTint', 'tint', false); check('oCones', 'cones', false); setWarp(5); view.inset = 'moon'; } },
    { id: 'lib', title: 'The wobble', tag: 'libration',
      html: `<p>To the eye the lock is not perfectly rigid. The Moon spins at a steady rate, but its orbit is an ellipse, so it runs ahead and falls behind, rocking east and west by up to 8°. Its axis is tilted 6.7° to its orbit, so it also nods north and south.</p><p>In the small window, watch the ring that marks the centre of the near side drift around the disc, and the disc itself swell and shrink as the distance changes. Over time we see 59% of the surface.</p>`,
      run() { check('oMarks', 'marks', false); setSpin('lock'); setScale(12); setFocus('earth', false, 1.3e6); view.el = 1.05; check('oTint', 'tint', false); check('oPin', 'pin', true); setWarp(5); view.inset = 'moon'; } },
    { id: 'lunar', title: 'Lunar eclipse', tag: 'jump to next',
      html: `<p id="lunarInfo"></p><p>The cones show Earth's shadow: the dark inner <span class="c-um">umbra</span> and the faint outer penumbra. The Moon's orbit is tilted 5.1° to Earth's, so most months it passes above or below the shadow.</p><p>Inside the umbra the Moon turns red. The only light reaching it has been bent through Earth's atmosphere: every sunrise and sunset on Earth at once.</p>`,
      run() { check('oMarks', 'marks', false); const e = nextEclipse('lunar'); if (!e) return; jumpTo(e.t - 2.4 * 3600); setSpin('lock'); setScale(1); setFocus('moon', false, 5.2e4); view.frame = 'inertial'; const m = C.rel(sim, 2, 1); view.az = Math.atan2(m[1], m[0]) + 1.9; view.el = 0.3; check('oCones', 'cones', true); check('oTint', 'tint', false); setWarp(2); view.inset = 'moon'; dir = 1; playing = true; refreshWarp();
        $('lunarInfo').innerHTML = `<b>${e.type} lunar eclipse</b>, deepest at ${utc(e.t)}. ${e.type === 'Total' ? 'The whole Moon passes through the umbra.' : fmt(Math.max(0, e.mag) * 100) + '% of the Moon\'s width enters the umbra.'}`; } },
    { id: 'solar', title: 'Solar eclipse', tag: 'jump to next',
      html: `<p id="solarInfo"></p><p>The Moon's shadow narrows to a point almost exactly at Earth's distance. The dark spot racing across the surface is rarely more than 250 km wide, which is why a total eclipse is so rare at any one place.</p><p>The small window looks from Earth's centre toward the Sun as the dark Moon slides across it.</p>`,
      run() { check('oMarks', 'marks', false); const e = nextEclipse('solar'); if (!e) return; jumpTo(e.t - 1.6 * 3600); setScale(1); setFocus('earth', false, 3.4e4); view.frame = 'inertial'; const m = C.rel(sim, 2, 1); view.az = Math.atan2(m[1], m[0]) + 0.45; view.el = 0.35; check('oCones', 'cones', true); check('oTint', 'tint', false); setWarp(2); view.inset = 'sun'; dir = 1; playing = true; refreshWarp();
        $('solarInfo').innerHTML = `<b>${e.type} solar eclipse</b>, greatest at ${utc(e.t)}.` + (e.umbraWidth ? ` The ${e.type === 'Total' ? 'umbra' : 'ring-eclipse zone'} is about ${fmt(e.umbraWidth)} km across where it meets the ground.` : ''); } },
    { id: 'scale', title: 'True scale', tag: '×1',
      html: `<p>Everything is now its true size. About 30 Earths would fit in the gap, and light needs 1.3 seconds to cross it.</p><p>Scroll out until the Sun comes into view. It is roughly 390 times farther away than the Moon, and 400 times wider, which is why the two look the same size in our sky.</p>`,
      run() { check('oMarks', 'marks', false); setSpin('lock'); setScale(1); setFocus('earth', false, 1.0e6); view.el = 0.5; check('oTint', 'tint', false); check('oRulers', 'rulers', true); check('oCones', 'cones', false); setWarp(4); } }
  ];
  const dot = c => `<span style="color:${c}">●</span>`;
  LESSONS.push(
    { id: 'sats', x: 1, title: 'Everything in Earth orbit', tag: fmt(CATALOG.sat.n) + ' objects',
      html: `<p>Every dot is a real tracked object. ${dot('#6fb4ff')} Starlink, ${dot('#ffe2a0')} other satellites, ${dot('#ff9a66')} spent rocket stages, ${dot('#858d96')} debris and unidentified objects. Switch each group on or off under View.</p><p>The dense shell hugging the planet is low Earth orbit, a few hundred kilometres up. The thin ring far out over the equator is the geostationary belt at 35,786 km, where one orbit takes exactly one day, so those satellites hang over one spot on the ground.</p><p>Hover a dot for its name and height, click to follow it, or ask “find ISS”.</p><p class="note">Orbits come from a public tracking catalogue dated 10 March 2026. The orbit shapes are real. Positions along each orbit drift after a few weeks, and anything launched since is missing.</p>`,
      run() { setSpin('lock'); setScale(1); ['s0', 's1', 's2', 's3'].forEach(k => { view[k] = true; }); check('oTint', 'tint', false); check('oMarks', 'marks', false); check('oCones', 'cones', false); setFocus('earth', false, 6.2e4); view.el = 0.5; view.frame = 'inertial'; setWarp(1); view.inset = 'moon'; syncChecks(); } },
    { id: 'surface', x: 1, title: 'Earth up close', tag: 'real imagery',
      html: `<p>The surface is NASA's Blue Marble satellite mosaic, with real city lights on the night side, a real cloud pattern, and terrain shading. The camera now turns with the ground, so drag to slide across the map and scroll to drop to about 130 km.</p><p>Click anywhere for the country, nearest city, local time and where the Sun and Moon stand in that sky, plus a link that opens the same spot in Google Earth at street level. Ask “go to Nairobi” or “fly to JFK” to travel.</p><p>More layers are in the Earth tab: airports with their routes, volcanoes, 23,000 earthquakes, plate boundaries, rivers and summits. Only the working non-Starlink satellites are shown here so the map stays readable; the rest are under View. Click any satellite to ride along and see its path over the ground.</p><p class="note">The cloud layer is a single snapshot, not today's weather.</p>`,
      run() { setSpin('lock'); setScale(1); check('oTint', 'tint', false); check('oMarks', 'marks', false); check('oCones', 'cones', false); check('oRulers', 'rulers', false); view.s0 = view.s2 = view.s3 = false; view.s1 = true; setFocus('earth', false, RAD[1] + 9000); setFrame('earth'); const sp = C.toFrame(C.earthFrame(sim.t), C.unit(C.rel(sim, 0, 1))); view.az = Math.atan2(sp[1], sp[0]) - 0.5; view.el = 0.45; setWarp(1); view.inset = 'moon'; syncChecks(); } },
    { id: 'belt', x: 1, title: 'Asteroid belt and Trojans', tag: 'Mars to Jupiter',
      html: `<p>${dot('#c9b48c')} The main belt between Mars and Jupiter. ${dot('#8fd18a')} The Trojans: two swarms that share Jupiter's orbit, one 60° ahead of the planet and one 60° behind, held there by the combined pull of Jupiter and the Sun.</p><p>Shown here are the largest known bodies of each group, not all of them: over a million asteroids have been catalogued. Notice how empty the belt really is at true scale.</p><p>Hover any dot for its name. Ceres, Vesta, Pallas and Hygiea are labelled.</p>`,
      run() { check('oMarks', 'marks', false); check('oCones', 'cones', false); view.belt = view.troj = true; setFocus('sun', false, 1.9e9); view.el = 1.2; view.frame = 'inertial'; setWarp(7); syncChecks(); } },
    { id: 'jup', x: 1, title: 'Jupiter and its moons', tag: '80 moons',
      html: `<p>The four big moons are Io, Europa, Ganymede and Callisto. Watch the inner three: for every orbit of Ganymede, Europa makes two and Io makes four. That rhythm keeps squeezing Io and powers its volcanoes.</p><p>Zoom out to see the cloud of small outer moons. Most of those are captured asteroids, and many orbit backwards.</p><p class="note">Moons of other planets follow fixed average orbits here, so their positions are close but not exact.</p>`,
      run() { check('oMarks', 'marks', false); check('oCones', 'cones', false); view.moons = true; setFocus('jupiter', false, 5.2e6); view.el = 0.5; view.frame = 'inertial'; setWarp(4); syncChecks(); } },
    { id: 'saturn', x: 1, title: 'Saturn and its rings', tag: '79 moons',
      html: `<p>The rings span 137,000 km from the planet's centre but are only tens of metres thick. The dark gap is the Cassini Division; the planet's shadow falls across the rings behind it.</p><p>Titan, the large orange moon, is bigger than Mercury. Zoom out for the rest of the family.</p>`,
      run() { check('oMarks', 'marks', false); check('oCones', 'cones', false); view.moons = true; setFocus('saturn', false, 7.5e5); view.el = 0.32; view.frame = 'inertial'; setWarp(3); syncChecks(); } },
    { id: 'kuiper', x: 1, title: 'Kuiper belt and comets', tag: 'beyond Neptune',
      html: `<p>${dot('#86b6ff')} Icy bodies beyond Neptune, including Pluto, Eris, Haumea and Makemake, plus the centaurs that wander between the giant planets. ${dot('#e6f0f5')} Comets, most of them on long stretched paths.</p><p>Time is running at one year per second. Neptune needs 165 seconds to go round; distant Sedna barely moves.</p>`,
      run() { check('oMarks', 'marks', false); check('oCones', 'cones', false); view.outer = view.comets = true; setFocus('sun', false, 1.5e10); view.el = 0.95; view.frame = 'inertial'; setWarp(8); syncChecks(); } },
    { id: 'helio', x: 1, title: 'Edge of the heliosphere', tag: '120 au',
      html: `<p>The Sun blows a bubble of thin, fast gas around the whole solar system. At the <span style="color:#f2bb62">termination shock</span> that wind abruptly slows. At the <span style="color:#7fd0ff">heliopause</span> it stops, and interstellar space begins.</p><p>Voyager 1 crossed the heliopause in 2012 at 121.6 au and Voyager 2 in 2018 at 119 au. Both are still flying, with Pioneer 10, Pioneer 11 and New Horizons behind them.</p><p class="note">The two crossings are measured. The rest of the bubble's shape, especially the tail, is not known and is drawn as an illustration. Probe positions are straight-line estimates.</p>`,
      run() { check('oMarks', 'marks', false); check('oCones', 'cones', false); view.helio = true; setFocus('sun', false, 5.2e10); view.el = 0.4; view.az = -0.4; view.frame = 'inertial'; setWarp(8); syncChecks(); } });
  LESSONS.forEach(L => {
    if (L.id === 'sats') { const h = document.createElement('h3'); h.textContent = 'Explore the solar system'; $('lessons').appendChild(h); }
    const d = document.createElement('div'); d.className = 'lesson'; d.id = 'L-' + L.id;
    d.innerHTML = `<button type="button"><b>${L.title}</b><em>${L.tag}</em></button><div class="txt">${L.html}</div>`;
    d.firstChild.onclick = () => runLesson(L.id); $('lessons').appendChild(d);
  });
  function runLesson(id) {
    const L = LESSONS.find(l => l.id === id); document.querySelectorAll('.lesson').forEach(e => e.classList.toggle('on', e.id === 'L-' + id));
    if (mission || plan) clearMission(true); L.run(); syncSegs();
  }
  document.addEventListener('click', e => { const b = e.target.closest('.spinBtn'); if (b) setSpin(b.dataset.v); });

  // ------------------------------------------------------------------ view tab wiring
  function seg(id, fn) { $(id).addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; [...$(id).children].forEach(x => x.classList.toggle('on', x === b)); fn(b.dataset.v); }); }
  seg('frameSeg', v => setFrame(v));
  seg('spinSeg', setSpin); seg('capSeg', v => { capture = v === '1'; });
  const CHK = [['oMoons', 'moons'], ['oBelt', 'belt'], ['oTroj', 'troj'], ['oOuter', 'outer'], ['oComets', 'comets'], ['oHelio', 'helio'], ['oS0', 's0'], ['oS1', 's1'], ['oS2', 's2'], ['oS3', 's3'], ['eClouds', 'clouds'], ['eLights', 'lights'], ['eRelief', 'relief'], ['eBorders', 'borders'], ['eStates', 'states'], ['eNames', 'names'], ['eGrat', 'grat'], ['eRivers', 'rivers'], ['eAir', 'air'], ['eVolc', 'volc'], ['eQuake', 'quake'], ['ePlates', 'plates'], ['ePeaks', 'peaks']];
  seg('imgSeg', v => { view.img = v; if (v === 'terr') loadTerrain(); applyImagery(); });
  $('bSurface').onclick = () => runLesson('surface');
  CHK.forEach(([id, k]) => { $(id).onchange = e => { view[k] = e.target.checked; sbT = NaN; }; });
  function syncChecks() { CHK.forEach(([id, k]) => { $(id).checked = view[k]; }); sbT = NaN; }
  function ensureVisible(key) { const kind = key.split(':')[0], k = +key.split(':')[1]; if (kind === 'sat') { setScale(1); ['s0', 's1', 's2', 's3'].forEach(q => { view[q] = true; }); } if (kind === 'moon') view.moons = true; if (kind === 'probe') view.helio = true; if (kind === 'small') { const g = SBG.find(q => k >= q.a && k < q.b); view[g.key] = true; } syncChecks(); }
  $('goto').onchange = e => { if (e.target.value) setFocus(e.target.value, true); };
  function syncSegs() { [...$('frameSeg').children].forEach(x => x.classList.toggle('on', x.dataset.v === view.frame)); }
  document.querySelectorAll('#focusRow [data-focus]').forEach(b => b.onclick = () => setFocus(b.dataset.focus, true));
  $('bTop').onclick = () => { view.el = 1.56; }; $('bSys').onclick = () => { setFocus('sun', true, 1.3e10); view.el = 1.0; };
  $('scale').oninput = e => setScale(+e.target.value);
  [['oOrbits', 'orbits'], ['oCones', 'cones'], ['oTint', 'tint'], ['oPin', 'pin'], ['oRulers', 'rulers'], ['oAxes', 'axes'], ['oLabels', 'labels'], ['oMarks', 'marks']].forEach(([id, k]) => { $(id).onchange = e => { view[k] = e.target.checked; }; });
  $('bInset').onclick = () => { view.inset = { spin: 'moon', moon: 'earth', earth: 'sun', sun: 'spin' }[view.inset]; if (view.inset === 'spin') turnRef = { W: curW(), t: sim.t }; };
  document.querySelectorAll('#tabs .tab[data-tab]').forEach(b => b.onclick = () => showTab(b.dataset.tab));
  function showTab(t) { document.querySelectorAll('#tabs .tab[data-tab]').forEach(x => x.classList.toggle('on', x.dataset.tab === t)); document.querySelectorAll('.pane').forEach(p => p.classList.toggle('on', p.id === 't-' + t)); $('panel').classList.remove('shut'); $('collapse').textContent = '▾'; resize(); }
  $('collapse').onclick = () => { const s = $('panel').classList.toggle('shut'); $('collapse').textContent = s ? '▸' : '▾'; resize(); };

  // ------------------------------------------------------------------ data + equations
  const kv = rows => rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td></tr>`).join('');
  function findEvents() {
    const ev = [], f = C.findPhase(sim, Math.PI), n = C.findPhase(sim, 0), l = nextEclipse('lunar'), s = nextEclipse('solar');
    if (f) ev.push(['Full Moon', f]); if (n) ev.push(['New Moon', n]);
    if (l) ev.push([l.type + ' lunar eclipse', l.t, l.t - 2.4 * 3600]); if (s) ev.push([s.type + ' solar eclipse', s.t, s.t - 1.6 * 3600]);
    ev.sort((a, b) => a[1] - b[1]);
    $('events').innerHTML = ''; ev.forEach(e => { const d = document.createElement('div'); d.className = 'ev'; d.innerHTML = `<b>${e[0]}</b><span>${utc(e[1])}</span>`; const b = document.createElement('button'); b.className = 'btn sq'; b.textContent = 'Go'; b.onclick = () => jumpTo(e[2] || e[1] - 3600); d.appendChild(b); $('events').appendChild(d); });
    return ev;
  }
  $('bEvents').onclick = findEvents;
  const sci = (x, d) => { const e = Math.floor(Math.log10(Math.abs(x))); return fmt(x / Math.pow(10, e), d === undefined ? 2 : d) + '×10<sup>' + e + '</sup>'; };
  function updatePanels() {
    const rm = C.rel(sim, 2, 1), vm = C.relv(sim, 2, 1), muEM = GM[1] + GM[2], el = C.elements(rm, vm, muEM), ph = C.phase(sim), lib = C.libration(sim, spin);
    const re = C.rel(sim, 1, 0), ve = C.relv(sim, 1, 0), elE = C.elements(re, ve, GM[0] + GM[1]), dES = C.len(re), dSM = C.len(C.rel(sim, 2, 0));
    const pane = document.querySelector('.pane.on').id;
    // inset caption (always)
    if (view.inset === 'spin') {
      if (!turnRef) turnRef = { W: curW(), t: sim.t };
      const deg = (curW() - turnRef.W) / D2R, days = (sim.t - turnRef.t) / DAY;
      $('insetTitle').textContent = 'Moon from above · camera fixed to stars';
      $('insetCap').innerHTML = `<b>Turned ${fmt(Math.abs(deg))}° against the stars</b> in ${fmt(Math.abs(days), 1)} days` + (Math.abs(deg) >= 360 ? ` (${fmt(Math.abs(deg) / 360, 1)} turns)` : '') + `<br><span style="color:#fff">white</span>: to a fixed star · <span style="color:var(--amber)">amber</span>: to Earth<br><span style="color:var(--ice)">cyan pin</span>: fixed to the Moon's surface` + (spin ? `<br><span style="color:var(--ember)">lock broken: ${spinMode === 'none' ? 'no spin' : '2× spin'}</span>` : '');
    } else if (view.inset === 'moon') {
      $('insetTitle').textContent = 'Moon, seen from Earth';
      $('insetCap').innerHTML = `<b>${ph.name}</b> · ${fmt(ph.lit * 100, 1)}% lit<br>disc ${fmt(2 * Math.asin(RAD[2] / el.r) / D2R * 60, 1)}′ wide · field 0.72°<br>tilt toward us: ${lib.lon >= 0 ? 'E' : 'W'} ${fmt(Math.abs(lib.lon), 1)}° ${lib.lat >= 0 ? 'N' : 'S'} ${fmt(Math.abs(lib.lat), 1)}°` + (spin ? `<br><span style="color:var(--ember)">lock broken: ${spinMode === 'none' ? 'no spin' : '2× spin'}</span>` : '');
    } else if (view.inset === 'sun') {
      const sep = Math.acos(Math.max(-1, Math.min(1, C.dot(C.unit(rm), C.unit(C.mul(re, -1)))))) / D2R;
      $('insetTitle').textContent = 'Sun, seen from Earth';
      $('insetCap').innerHTML = `<b>Moon ${fmt(sep, 2)}° from the Sun</b><br>Sun ${fmt(2 * Math.asin(RAD[0] / dES) / D2R * 60, 1)}′ wide · Moon ${fmt(2 * Math.asin(RAD[2] / el.r) / D2R * 60, 1)}′ wide<br>Viewed from Earth's centre, field 1.5°. They overlap when closer than about 0.5°.`;
    } else {
      $('insetTitle').textContent = 'Earth, seen from the Moon';
      $('insetCap').innerHTML = `<b>Earth ${fmt(ph.earthLit * 100, 1)}% lit</b><br>disc ${fmt(2 * Math.asin(RAD[1] / el.r) / D2R, 2)}° wide · field 2.6°<br>From the near side Earth never rises or sets. It hangs in one spot and spins.`;
    }
    if (pane === 't-data') {
      $('kvMoon').innerHTML = kv([['Distance, centre to centre', fmt(el.r) + ' km'], ['Light travel time', fmt(el.r / C.CLIGHT, 3) + ' s'], ['Speed', fmt(el.v, 3) + ' km/s'], ['Phase', ph.name], ['Sunlit part we see', fmt(ph.lit * 100, 1) + ' %'],
      ['Orbit size (semi-major axis)', fmt(el.a) + ' km'], ['Orbit stretch (eccentricity)', fmt(el.e, 4)], ['Closest / farthest', fmt(el.rp) + ' / ' + fmt(el.ra) + ' km'], ['Tilt to Earth\'s orbit', fmt(el.inc / D2R, 2) + '°'], ['Period of this ellipse', fmt(el.period / DAY, 2) + ' d'], ['Wobble E–W / N–S', fmt(lib.lon, 2) + '° / ' + fmt(lib.lat, 2) + '°']]);
      const pi = view.focus in bodyIdx && bodyIdx[view.focus] >= 3 ? bodyIdx[view.focus] : view.focus.startsWith('moon:') ? MOONS[+view.focus.slice(5)].par : 1;
      const rp = C.rel(sim, pi, 0), elP = C.elements(rp, C.relv(sim, pi, 0), GM[0] + GM[pi]), dP = C.len(rp), nm = MOONS.filter(m => m.par === pi).length + (pi === 1 ? 1 : 0);
      $('hPlanet').textContent = BN[pi] + ', relative to the Sun';
      $('kvEarth').innerHTML = kv([['Distance from the Sun', fmt(dP) + ' km'], ['', fmt(dP / C.AU, 4) + ' au'], ['Sunlight takes', dP / C.CLIGHT < 6000 ? fmt(dP / C.CLIGHT / 60, 2) + ' min' : fmt(dP / C.CLIGHT / 3600, 2) + ' h'], ['Speed', fmt(elP.v, 3) + ' km/s'], ['Eccentricity', fmt(elP.e, 4)], ['Tilt to Earth\'s orbit', fmt(elP.inc / D2R, 2) + '°'], ['One orbit', elP.period / DAY < 800 ? fmt(elP.period / DAY, 2) + ' d' : fmt(elP.period / DAY / 365.25, 2) + ' yr'], ['Radius', fmt(RAD[pi]) + ' km'], ['Moons in this model', fmt(nm)]].concat(pi === 1 ? [] : [['Distance from Earth', fmt(C.len(C.rel(sim, pi, 1)) / C.AU, 4) + ' au']]));
      $('kvSim').innerHTML = kv([['Gravity model', 'Newtonian, 11 bodies'], ['Integrator', '4th-order symplectic'], ['Time step', sim.ship ? fmt(Math.min(120, Math.max(.5, 0.012 * C.shipTdyn(sim))), 1) + ' s (adaptive)' : (WARPS[warpIdx][0] > 2.6e7 * 5 ? '3,600 s' : WARPS[warpIdx][0] > 2.6e6 ? '900 s' : '120 s')], ['Energy drift ΔE/E', ((C.energy(sim) - E0) / E0).toExponential(1)], ['Start state', 'JPL DE421, nearest 1 Jan'], ['Frame', 'ecliptic J2000']]);
    }
    if (pane === 't-eq') {
      const mE = GM[1] / C.G, mM = GM[2] / C.G, mS = GM[0] / C.G, FE = C.G * mE * mM / (el.r * el.r) * 1000, FS = C.G * mS * mM / (dSM * dSM) * 1000;
      const sh = C.shadowGeom(sim, 1, 2), vv = Math.sqrt(muEM * (2 / el.r - 1 / el.a)), n = C.MOON_SPIN_RATE;
      const E = (h, f, n2, p) => `<div class="eq"><h4>${h}</h4><div class="f">${f}</div><div class="n">${n2}</div>${p ? `<p>${p}</p>` : ''}</div>`;
      $('eqs').innerHTML =
        E('Gravity between two bodies', '<i>F</i> = <i>G</i> <i>M</i> <i>m</i> / <i>r</i>²', `Earth on Moon: r = ${fmt(el.r)} km → <b>${sci(FE)} N</b><br>Sun on Moon: r = ${fmt(dSM)} km → <b>${sci(FS)} N</b>`, `The Sun pulls on the Moon ${fmt(FS / FE, 2)} times harder than Earth does. The Moon stays with us because the Sun pulls Earth along almost identically.`) +
        E('Speed anywhere on an orbit (vis-viva)', '<i>v</i>² = <i>μ</i> (2/<i>r</i> − 1/<i>a</i>)', `μ = ${fmt(muEM, 1)} km³/s² · r = ${fmt(el.r)} km · a = ${fmt(el.a)} km<br>→ v = <b>${fmt(vv, 4)} km/s</b> (simulated: ${fmt(el.v, 4)})`, 'Closer in means faster. This is why the Moon runs ahead of its steady spin near perigee, and we peek around its edge.') +
        E('Kepler\'s third law', '<i>T</i> = 2π √(<i>a</i>³ / <i>μ</i>)', `a = ${fmt(el.a)} km → T = <b>${fmt(el.period / DAY, 3)} days</b>`, 'This value shifts from week to week because the Sun keeps reshaping the Moon\'s ellipse. The long-run average is 27.32 days.') +
        E('Tidal lock', '<i>ω</i><sub>spin</sub> = <i>ω</i><sub>orbit</sub>', `spin: one turn per <b>${fmt(TAU / n / DAY, 4)} d</b> · mean orbit: <b>${fmt(TAU / n / DAY, 4)} d</b><br>orbit rate right now: ${fmt(C.len(el.h) / (el.r * el.r) / n * 100, 1)}% of the spin rate`, 'The two averages are equal, but the orbit rate swings above and below the spin rate. The difference is the east–west wobble.') +
        E('Length of Earth\'s shadow', '<i>L</i> = <i>R</i><sub>⊕</sub> <i>D</i> / (<i>R</i><sub>☉</sub> − <i>R</i><sub>⊕</sub>)', `D = ${fmt(dES)} km → L = <b>${fmt(sh.umbraLen)} km</b><br>umbra radius at the Moon's distance: ${fmt(RAD[1] - el.r * (RAD[0] - RAD[1]) / dES)} km (${fmt((RAD[1] - el.r * (RAD[0] - RAD[1]) / dES) / RAD[2], 2)} Moon radii)`, `Right now the Moon's centre is ${fmt(sh.z > 0 ? sh.rho : NaN)} km from the shadow's axis${sh.z > 0 ? '' : ' (it is on the sunward side)'}. An eclipse needs that under about ${fmt(sh.ru + RAD[2])} km.`) +
        E('Rocket equation', 'Δ<i>v</i> = <i>g</i><sub>0</sub> <i>I</i><sub>sp</sub> ln(<i>m</i><sub>0</sub> / <i>m</i><sub>1</sub>)', plan ? `Δv = ${fmt((plan.dvTLI + (plan.capture ? plan.dvLOI : 0)) * 1000)} m/s, I<sub>sp</sub> = 450 s → m<sub>0</sub>/m<sub>1</sub> = <b>${fmt(Math.exp((plan.dvTLI + (plan.capture ? plan.dvLOI : 0)) / (9.80665e-3 * 450)), 2)}</b>` : 'Plot a course in the Mission tab to fill this in.', 'How much of the ship must be propellant to change its speed by Δv.') +
        E('What stays constant', '<i>E</i> = Σ ½<i>mv</i>² − Σ <i>G m<sub>i</sub> m<sub>j</sub></i> / <i>r<sub>ij</sub></i>', `drift since the last jump: ΔE/E = <b>${((C.energy(sim) - E0) / E0).toExponential(1)}</b>`, 'Total energy should never change. How little it drifts is a direct check on the integrator.');
    }
    if (pane === 't-mission' && mission) {
      const rows = [['Stage', { countdown: 'On the pad', parking: 'Parking orbit', coast: 'Coasting to the Moon', orbit: 'Lunar orbit', flyby: 'Past the Moon', impact: 'Impact' }[mission.phase]], ['Mission clock', (sim.t < plan.tLaunch ? 'T−' : 'T+') + dur(sim.t - plan.tLaunch)]];
      if (sim.ship) { const dE = C.len(C.rel(sim, C.SHIP, 1)), dM = C.len(C.rel(sim, C.SHIP, 2)); rows.push(['Height above Earth', fmt(dE - RAD[1]) + ' km'], ['Height above Moon', fmt(dM - RAD[2]) + ' km'], ['Speed, relative to Earth', fmt(C.len(C.relv(sim, C.SHIP, 1)), 3) + ' km/s'], ['Speed, relative to Moon', fmt(C.len(C.relv(sim, C.SHIP, 2)), 3) + ' km/s'], ['Δv spent', fmt(mission.dv * 1000) + ' m/s']); }
      $('kvShip').innerHTML = kv(rows);
    }
    // clock + chips
    $('clock').textContent = utc(sim.t, true); $('clockSub').textContent = 'JD ' + (C.jdFromT(sim.t)).toFixed(4) + ' TDB';
    $('chips').innerHTML = (view.scale > 1 ? `<span class="hot">Earth and Moon drawn ×${view.scale} · distances true</span>` : '<span>true scale</span>') + (warpLimited ? '<span class="hot">speed capped to keep the ship\'s orbit accurate</span>' : '') + (satsDrawn ? `<span>${fmt(SAT.n)} objects in Earth orbit · tracking data of ${utc(SAT.t0).slice(0, 10)}</span>` : (view.scale > 1 && RAD[1] * view.scale / view.dist > 0.02 ? '<span>satellites hidden while Earth is enlarged</span>' : '')) + `<span>11-body gravity · energy drift ${((C.energy(sim) - E0) / E0).toExponential(1)}</span>`;
    if (document.activeElement !== $('dateIn')) $('dateIn').value = new Date(C.msFromT(sim.t)).toISOString().slice(0, 16);
    if (sim.ship) { const dE = C.len(C.rel(sim, C.SHIP, 1)) - RAD[1], dM = C.len(C.rel(sim, C.SHIP, 2)) - RAD[2]; LB.ship.lastChild.innerHTML = `Ship<small>${dM < dE ? fmt(dM) + ' km above Moon' : fmt(dE) + ' km above Earth'}</small>`; }
    else if (mission && mission.phase === 'countdown') LB.ship.lastChild.innerHTML = `Ship<small>T−${dur(sim.t - plan.tLaunch)}</small>`;
    LB.rule.lastChild.textContent = fmt(el.r) + ' km';
  }

  // ------------------------------------------------------------------ ask bar
  function say(html, q) { const d = document.createElement('div'); if (q) d.className = 'q'; d.innerHTML = html; $('log').appendChild(d); while ($('log').children.length > 5) $('log').firstChild.remove(); }
  function ask(raw) {
    const s = raw.toLowerCase().trim(); if (!s) return; say('› ' + raw.replace(/</g, '&lt;'), true);
    const has = (...w) => w.some(x => s.includes(x)), el = C.elements(C.rel(sim, 2, 1), C.relv(sim, 2, 1), GM[1] + GM[2]);
    const names = Object.keys(bodyIdx).concat('ship').filter(b => s.includes(b)), P = n => n === 'ship' ? shipPos() : C.pos(sim, bodyIdx[n]);
    const dm = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})(?:[t ](\d{1,2}):(\d{2}))?/);
    if (has('help', 'what can')) return say('Try: <b>how far is the moon</b> · <b>speed of the moon</b> · <b>phase</b> · <b>next lunar eclipse</b> · <b>next solar eclipse</b> · <b>next full moon</b> · <b>why one side</b> · <b>plot course from Baikonur</b> · <b>go to 2027-08-02</b> · <b>look at saturn</b> · <b>how far is jupiter</b> · <b>find ISS</b> · <b>find Titan</b> · <b>where is Voyager 1</b> · <b>find Halley</b> · <b>go to Nairobi</b> · <b>fly to JFK</b> · <b>go to 27.99, 86.93</b> · <b>how many satellites</b> · <b>pause</b>');
    if (has('eclipse')) {
      const kind = has('solar', 'sun') ? 'solar' : 'lunar', e = nextEclipse(kind); if (!e) return say('No eclipse found in the next few years of simulated time.');
      say(`Next ${kind} eclipse: <b>${e.type}</b>, ${utc(e.t)}. Taking you there.`); return runLesson(kind);
    }
    if (has('full moon', 'new moon')) { const full = has('full'), t = C.findPhase(sim, full ? Math.PI : 0); return say(`Next ${full ? 'full' : 'new'} Moon: <b>${utc(t)}</b>, ${dur(t - sim.t)} from the current simulated time.`); }
    if (has('plot', 'course', 'launch', 'trajectory', 'mission')) {
      const i = SITES.findIndex(x => s.includes(x[0].split(/[ ,]/)[0].toLowerCase())); if (i >= 0) { $('site').value = i; syncSite(); }
      showTab('mission'); doPlan(); return;
    }
    if (dm) { const ms = Date.UTC(+dm[1], +dm[2] - 1, +dm[3], +(dm[4] || 0), +(dm[5] || 0)); jumpTo(C.tFromMs(ms)); return say(`Clock set to <b>${utc(sim.t)}</b>.`); }
    if (has('how many')) return say(`In this model: <b>${fmt(SAT.n)}</b> tracked objects in Earth orbit (${fmt(SAT.cnt[0])} Starlink, ${fmt(SAT.cnt[1])} other satellites, ${fmt(SAT.cnt[2])} rocket stages, ${fmt(SAT.cnt[3])} debris and unidentified), <b>${fmt(MOONS.length + 1)}</b> moons, <b>${fmt(SB.n)}</b> asteroids, Kuiper-belt objects and comets, and 5 probes leaving the solar system.`);
    if (has('satellites', 'starlink', 'debris', 'space junk')) { runLesson('sats'); showTab('guide'); return say(`Showing all <b>${fmt(SAT.n)}</b> tracked objects around Earth. Hover one for its name.`); }
    const fm = s.match(/(?:find|where is|where's|track|follow|show me|show|look at|go to|fly to|fly over|take me to|focus on|zoom to)\s+(?:the\s+)?(.+?)\??$/);
    if (fm && !dm) { const pl = findPlace(fm[1].replace(/^(?:to|over|above)\s+/, '')); if (pl && !(fm[1] in bodyIdx)) return say(flyTo(pl)); }
    if (fm && !names.length && !dm) { const key = findObject(fm[1]); if (key) { ensureVisible(key); setFocus(key, true); return say(describe(key)); } }
    if (has('tidal', 'locked', 'same side', 'one side', 'far side', 'dark side', 'one face')) { runLesson('lock'); showTab('guide'); return say('Keeping one face toward Earth all the way round is a spin: one turn per orbit. Watch the small window, whose camera is fixed to the stars, and the counter under it. Then try <b>No spin</b> in the Guide.'); }
    if (has('distance', 'how far', 'far is', 'far away', 'how close')) {
      const a = names[0] && names.length > 1 ? names[0] : 'earth', b = names.length > 1 ? names[1] : (names[0] && names[0] !== 'earth' ? names[0] : 'moon'), pa = P(a), pb = P(b);
      if (!pa || !pb) return say('There is no ship yet. Plot a course first.');
      const d = C.len(C.sub(pa, pb)); return say(`${a[0].toUpperCase() + a.slice(1)} to ${b}: <b>${fmt(d)} km</b> centre to centre` + (a !== 'ship' && b !== 'ship' ? `, ${fmt(d - RAD[bodyIdx[a]] - RAD[bodyIdx[b]])} km surface to surface` : '') + `. Light crosses it in ${d / C.CLIGHT < 100 ? fmt(d / C.CLIGHT, 2) + ' s' : fmt(d / C.CLIGHT / 60, 2) + ' min'}.` + (a === 'earth' && b === 'moon' ? ` It ranges from ${fmt(el.rp)} to ${fmt(el.ra)} km on the current orbit.` : ''));
    }
    if (has('speed', 'velocity', 'how fast')) {
      const b = names[0] || 'moon'; if (b === 'ship' && !sim.ship) return say('The ship has not launched.');
      const i = b === 'ship' ? C.SHIP : bodyIdx[b], ref = b === 'sun' ? -1 : (b === 'moon' || b === 'ship') ? 1 : 0;
      return say(ref < 0 ? 'The Sun barely moves here: it only circles the system\'s centre of mass at a few centimetres per second.' : `The ${b} is moving at <b>${fmt(C.len(C.relv(sim, i, ref)), 3)} km/s</b> relative to ${ref ? 'Earth' : 'the Sun'}.`);
    }
    if (has('phase', 'illuminat')) { const p = C.phase(sim); return say(`<b>${p.name}</b>, ${fmt(p.lit * 100, 1)}% of the visible disc is lit.`); }
    if (has('period', 'how long', 'month', 'orbit time')) return say(`The Moon's current ellipse has a period of <b>${fmt(el.period / DAY, 2)} days</b>. Averaged over years it is 27.32 days against the stars, and 29.53 days from one full Moon to the next.`);
    if (has('libration', 'wobble')) { const l = C.libration(sim, spin); runLesson('lib'); return say(`Right now the Moon is turned ${fmt(Math.abs(l.lon), 1)}° ${l.lon >= 0 ? 'east' : 'west'} and ${fmt(Math.abs(l.lat), 1)}° ${l.lat >= 0 ? 'north' : 'south'} of dead centre.`); }
    if (has('gravity', 'force', 'pull')) { showTab('eq'); return say('Opened the Equations tab: the first card shows the live pull of Earth and of the Sun on the Moon.'); }
    if (has('pause', 'stop', 'freeze')) { playing = false; refreshWarp(); return say('Paused.'); }
    if (has('play', 'resume', 'run')) { playing = true; refreshWarp(); return say('Running.'); }
    if (has('now', 'today')) { jumpTo(C.tFromMs(Date.now())); return say(`Clock set to now, ${utc(sim.t)}.`); }
    if (names.length && has('look', 'focus', 'show', 'view', 'zoom', 'go to', 'center', 'centre')) { setFocus(names[0], true); return say(`Looking at the ${names[0]}.`); }
    if (names.length === 1) { setFocus(names[0], true); return say(`Looking at the ${names[0]}.`); }
    { const pl = !names.length && findPlace(s); if (pl) return say(flyTo(pl)); }
    { const key = findObject(s); if (key) { ensureVisible(key); setFocus(key, true); return say(describe(key)); } }
    say('I did not catch that. Type <b>help</b> to see what I can answer.');
  }
  $('askForm').addEventListener('submit', e => { e.preventDefault(); const v = $('ask').value; $('ask').value = ''; ask(v); });

  // ================================================================== full solar system
  const AU = C.AU, SE_ = C.EARTH_POLE[1], CE_ = C.EARTH_POLE[2], eq2ecl = v => [v[0], CE_ * v[1] + SE_ * v[2], -SE_ * v[1] + CE_ * v[2]];
  const b64 = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  const f32 = s => new Float32Array(b64(s).buffer);
  const MU_S = GM[0];

  // ---------- planets ----------
  const PCOL = [0, 0, 0, '#b9aea0', '#ead9a8', '#e0865a', '#e3c59a', '#ecd9a4', '#a5e6ea', '#6f95ff', '#d8bfa0'];
  const PPOLE = [0, 0, 0, [281.01, 61.41], [272.76, 67.16], [317.681, 52.887], [268.057, 64.495], [40.589, 83.537], [257.311, -15.175], [299.36, 43.46], [132.993, -6.163]];
  const PROT = [0, 0, 0, 1407.6, -5832.5, 24.6229, 9.925, 10.656, -17.24, 16.11, -153.29];   // hours
  const pFrame0 = PPOLE.map(p => { if (!p) return null; const ra = p[0] * D2R, de = p[1] * D2R, z = eq2ecl([Math.cos(de) * Math.cos(ra), Math.cos(de) * Math.sin(ra), Math.sin(de)]), x = C.unit(C.cross([0, 0, 1], z)); return [x, C.cross(z, x), z]; });
  function planetFrame(i, t) { const f = pFrame0[i], a = TAU * t / (PROT[i] * 3600), c = Math.cos(a), s = Math.sin(a), x = C.add(C.mul(f[0], c), C.mul(f[1], s)); return [x, C.cross(f[2], x), f[2]]; }
  function bandTexture(i) {
    const Wd = 512, Hd = 256, cv = document.createElement('canvas'); cv.width = Wd; cv.height = Hd; const c = cv.getContext('2d'), r = rng(40 + i);
    const grad = stops => { const g = c.createLinearGradient(0, 0, 0, Hd); stops.forEach((s, k) => g.addColorStop(k / (stops.length - 1), s)); c.fillStyle = g; c.fillRect(0, 0, Wd, Hd); };
    const blobs = (n, cols, a, sx, sy) => { for (let k = 0; k < n; k++) soft(c, r() * Wd, r() * Hd, sx * (.4 + r()), sy * (.4 + r()), cols[Math.floor(r() * cols.length)], a, .2); };
    if (i === 3) { grad(['#8d877f', '#9a938a', '#8d877f']); blobs(500, ['60,58,55', '170,165,158'], .16, 14, 10); }
    if (i === 4) { grad(['#d9c58e', '#efe0b0', '#e6d39c', '#efe0b0', '#d9c58e']); blobs(160, ['255,246,214', '196,170,110'], .13, 90, 10); }
    if (i === 5) { grad(['#f2efe9', '#c9774a', '#c46a3c', '#b96033', '#c9774a', '#f4f1ec']); blobs(140, ['96,52,34', '214,140,96'], .22, 46, 22); soft(c, Wd * .7, Hd * .42, 40, 26, '70,40,30', .5, .3); }
    if (i === 6) { grad(['#8f7b62', '#cdb48f', '#e9dcc0', '#b9895f', '#efe3c8', '#c9a377', '#f0e6cf', '#b07f58', '#e6d6b6', '#c4a27a', '#8f7b62']); blobs(260, ['255,244,220', '150,104,70'], .10, 70, 5); soft(c, Wd * .3, Hd * .62, 26, 13, '190,84,52', .85, .5); }
    if (i === 7) { grad(['#a99873', '#d9c797', '#eadcae', '#d6c08c', '#efe2b8', '#dcc893', '#e8d9a8', '#cdb884', '#a99873']); blobs(160, ['255,246,214', '176,150,100'], .07, 90, 4); }
    if (i === 8) { grad(['#9fdfe4', '#b4ecee', '#a8e6e9', '#9fdfe4']); blobs(40, ['220,250,250'], .06, 120, 8); }
    if (i === 9) { grad(['#3558c8', '#4d74e6', '#3f66d8', '#5580ee', '#3558c8']); blobs(60, ['150,190,255', '30,50,150'], .10, 80, 5); soft(c, Wd * .6, Hd * .6, 22, 11, '24,40,120', .7, .4); }
    if (i === 10) { grad(['#b99a78', '#a8805c', '#c7ab88', '#8a6248', '#b99a78']); blobs(120, ['90,60,44', '220,200,170'], .16, 30, 16); soft(c, Wd * .5, Hd * .45, 50, 34, '240,228,206', .85, .5); }
    return cv;
  }
  const FRAG_PLANET = `
    #include <common>
    #include <logdepthbuf_pars_fragment>
    uniform vec3 uSun; uniform mat3 uFrame; uniform sampler2D uTex; varying vec3 vN; varying vec3 vW;
    void main(){
      #include <logdepthbuf_fragment>
      vec3 n = normalize(vN), bf = n*uFrame;
      vec3 alb = texture2D(uTex, vec2(atan(bf.y,bf.x)/6.28318530718 + 0.5, asin(clamp(bf.z,-1.,1.))/3.14159265359 + 0.5)).rgb;
      float ndl = dot(n, normalize(uSun));
      gl_FragColor = vec4(alb*(pow(max(ndl,0.),0.8)*1.15*smoothstep(-0.02,0.06,ndl) + 0.012), 1.0);
    }`;
  const planets = [];
  for (let i = 3; i < C.NB; i++) {
    const u = { uSun: { value: new THREE.Vector3() }, uFrame: { value: new THREE.Matrix3() }, uTex: { value: mkTex(bandTexture(i)) } };
    const m = new THREE.Mesh(sphere, new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG_PLANET })); m.frustumCulled = false; m.scale.setScalar(RAD[i]); scene.add(m);
    planets[i] = { mesh: m, u, orbit: mkLine(513, new THREE.Color(PCOL[i]).getHex(), .42) };
    const key = BN[i].toLowerCase(); mkLabel(key, '', BN[i], () => setFocus(key, true)); LB[key].style.color = PCOL[i];
  }
  // Saturn's rings
  const uRing = { uSunDir: { value: new THREE.Vector3() } };
  const ring = new THREE.Mesh(new THREE.RingGeometry(74500, 137000, 160, 1), new THREE.ShaderMaterial({
    uniforms: uRing, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vP; varying float vR;
      void main(){ vR = length(position.xy)/1000.0; vP = mat3(modelMatrix)*position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0);
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uSunDir; varying vec3 vP; varying float vR;
      void main(){
        #include <logdepthbuf_fragment>
        float a = vR < 92.0 ? 0.16 : vR < 117.6 ? 0.88 : vR < 122.2 ? 0.05 : (vR > 133.4 && vR < 133.8) ? 0.08 : 0.62;
        a *= 0.82 + 0.18*sin(vR*4.1)*sin(vR*1.3);
        vec3 s = normalize(uSunDir); float d = dot(vP, s);
        float lit = (d < 0.0 && length(vP - d*s) < 58232.0) ? 0.05 : 0.95;
        gl_FragColor = vec4(vec3(0.86,0.79,0.63)*lit, a);
      }`
  })); ring.frustumCulled = false; scene.add(ring);

  // ---------- moons of the other planets (Kepler orbits on fixed mean elements) ----------
  const MOONS = CATALOG.moons.map(m => ({ name: m[0], par: m[1], major: m[2], r: m[3], P: m[4], e: m[5], M0: m[6], ep: m[7], A: m.slice(8, 11), B: m.slice(11, 14), rel: [0, 0, 0], w: [0, 0, 0] }));
  function kepE(M, e) { M = C.wrapPi(M); let E = e > 0.8 ? Math.PI * Math.sign(M || 1) : M + e * Math.sin(M); for (let k = 0; k < 30; k++) { const d = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); E -= d; if (Math.abs(d) < 1e-9) break; } return E; }
  function moonRel(m, t) { const E = kepE(m.M0 + TAU * (C.jdFromT(t) - m.ep) / m.P, m.e), c = Math.cos(E) - m.e, s = Math.sin(E); return [m.A[0] * c + m.B[0] * s, m.A[1] * c + m.B[1] * s, m.A[2] * c + m.B[2] * s]; }
  const MCOL = { Io: '#f0d878', Europa: '#e8e2d2', Ganymede: '#b8a996', Callisto: '#8a7d70', Titan: '#e8a850', Enceladus: '#ffffff', Triton: '#e6cfc6', Charon: '#a8a09a', Iapetus: '#c9b79a', Phobos: '#a08a78', Deimos: '#b3a290' };
  const moonMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 12), new THREE.ShaderMaterial({
    uniforms: { uSunPos: { value: new THREE.Vector3() } },
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      uniform vec3 uSunPos; varying vec3 vC;
      void main(){ vec4 w = modelMatrix*instanceMatrix*vec4(position,1.0); vec3 c = (modelMatrix*instanceMatrix*vec4(0.,0.,0.,1.)).xyz;
        float l = max(dot(normalize(w.xyz - c), normalize(uSunPos - c)), 0.0);
        vC = instanceColor*(pow(l,0.75)*1.1 + 0.02); gl_Position = projectionMatrix*viewMatrix*w;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      varying vec3 vC;
      void main(){
        #include <logdepthbuf_fragment>
        gl_FragColor = vec4(vC,1.0); }`
  }), MOONS.length);
  moonMesh.frustumCulled = false; scene.add(moonMesh);
  { const col = new THREE.Color(); MOONS.forEach((m, k) => { moonMesh.setColorAt(k, col.set(MCOL[m.name] || '#9a958d')); }); }
  const mkPoints = (n, size, color, vcol) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); const p = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, color, vertexColors: !!vcol, transparent: true, depthWrite: false })); p.frustumCulled = false; scene.add(p); return p; };
  const moonPts = mkPoints(MOONS.length, 2.6, 0xcfc8bb), moonOrb = mkSeg(MOONS.length * 96 * 2, 0x9aa7b0, .17);
  MOONS.forEach((m, k) => { m.orb = []; for (let j = 0; j <= 96; j++) { const E = j / 96 * TAU, c = Math.cos(E) - m.e, s = Math.sin(E); m.orb.push([m.A[0] * c + m.B[0] * s, m.A[1] * c + m.B[1] * s, m.A[2] * c + m.B[2] * s]); } if (m.major) { mkLabel('moon:' + k, 'note', m.name, () => setFocus('moon:' + k, true)); const l = LB['moon:' + k]; l.style.color = '#d9d6cf'; l.style.pointerEvents = 'auto'; l.style.cursor = 'pointer'; } });
  const dummy = new THREE.Object3D();

  // ---------- small bodies: asteroids, Trojans, centaurs, Kuiper belt, comets ----------
  const SB = (() => {
    const el = f32(CATALOG.small.el), cls = b64(CATALOG.small.cls), names = CATALOG.small.names.split('\n'), n = CATALOG.small.n;
    const grp = c => c === 0 || c === 4 ? 0 : c === 1 ? 1 : c === 2 || c === 3 ? 2 : 3, order = [...Array(n).keys()].sort((a, b) => grp(cls[a]) - grp(cls[b]));
    const o = { n, names: [], cls: new Uint8Array(n), q: new Float64Array(n), e: new Float64Array(n), tp: new Float64Array(n), nn: new Float64Array(n), P: new Float64Array(n * 3), Q: new Float64Array(n * 3), pos: new Float32Array(n * 3), start: [0, 0, 0, 0, n] };
    order.forEach((src, k) => {
      const q = el[6 * src] * AU, e = el[6 * src + 1], i = el[6 * src + 2], O = el[6 * src + 3], w = el[6 * src + 4];
      o.names.push(names[src]); o.cls[k] = cls[src]; o.q[k] = q; o.e[k] = e; o.tp[k] = el[6 * src + 5] * DAY;
      const a = Math.abs(e - 1) < 1e-7 ? 0 : q / Math.abs(1 - e); o.nn[k] = a ? Math.sqrt(MU_S / (a * a * a)) : Math.sqrt(MU_S / (2 * q * q * q));
      const cO = Math.cos(O), sO = Math.sin(O), ci = Math.cos(i), si = Math.sin(i), cw = Math.cos(w), sw = Math.sin(w);
      o.P.set([cO * cw - sO * sw * ci, sO * cw + cO * sw * ci, sw * si], 3 * k); o.Q.set([-cO * sw - sO * cw * ci, -sO * sw + cO * cw * ci, cw * si], 3 * k);
      const g = grp(cls[src]); for (let j = g + 1; j < 4; j++) o.start[j] = k + 1;
    });
    return o;
  })();
  function smallXY(k, t) {                        // perifocal coordinates, km
    const e = SB.e[k], q = SB.q[k], dt = t - SB.tp[k];
    if (Math.abs(e - 1) < 1e-7) { const Wb = 1.5 * SB.nn[k] * dt, y = Math.cbrt(Wb + Math.sqrt(Wb * Wb + 1)), s = y - 1 / y; return [q * (1 - s * s), 2 * q * s]; }
    if (e < 1) { const a = q / (1 - e), E = kepE(SB.nn[k] * dt, e); return [a * (Math.cos(E) - e), a * Math.sqrt(1 - e * e) * Math.sin(E)]; }
    const a = q / (e - 1), M = SB.nn[k] * dt; let Hh = Math.asinh(M / e); for (let j = 0; j < 30; j++) { const d = (e * Math.sinh(Hh) - Hh - M) / (e * Math.cosh(Hh) - 1); Hh -= d; if (Math.abs(d) < 1e-9) break; }
    return [a * (e - Math.cosh(Hh)), a * Math.sqrt(e * e - 1) * Math.sinh(Hh)];
  }
  function smallHelio(k, t) { const xy = smallXY(k, t); return [SB.P[3 * k] * xy[0] + SB.Q[3 * k] * xy[1], SB.P[3 * k + 1] * xy[0] + SB.Q[3 * k + 1] * xy[1], SB.P[3 * k + 2] * xy[0] + SB.Q[3 * k + 2] * xy[1]]; }
  const SBG = [['belt', 0xc9b48c, 1.7], ['troj', 0x8fd18a, 1.7], ['outer', 0x86b6ff, 1.9], ['comets', 0xe6f0f5, 1.5]].map((g, j) => {
    const n = SB.start[j + 1] - SB.start[j], p = mkPoints(0, g[2], g[1]); p.geometry.setAttribute('position', new THREE.BufferAttribute(SB.pos.subarray(SB.start[j] * 3, SB.start[j + 1] * 3), 3)); return { key: g[0], pts: p, a: SB.start[j], b: SB.start[j + 1], n };
  });
  let sbT = NaN;
  function updateSmall(t) {
    if (Math.abs(t - sbT) < 900) return; sbT = t;
    for (const g of SBG) { if (!view[g.key]) continue;
      for (let k = g.a; k < g.b; k++) { const xy = smallXY(k, t), x = xy[0], y = xy[1]; if (!(x * x + y * y < 2.3e22)) { SB.pos[3 * k] = 1e16; continue; } SB.pos[3 * k] = SB.P[3 * k] * x + SB.Q[3 * k] * y; SB.pos[3 * k + 1] = SB.P[3 * k + 1] * x + SB.Q[3 * k + 1] * y; SB.pos[3 * k + 2] = SB.P[3 * k + 2] * x + SB.Q[3 * k + 2] * y; }
      g.pts.geometry.attributes.position.needsUpdate = true; }
  }
  const SB_NAMED = ['1 Ceres', '4 Vesta', '2 Pallas', '10 Hygiea', '136199 Eris', '136108 Haumea', '136472 Makemake', '90377 Sedna', '225088 Gonggong', '50000 Quaoar', '90482 Orcus', '1P/Halley', '2060 Chiron', '624 Hektor'].map(nm => SB.names.indexOf(nm)).filter(k => k >= 0);
  SB_NAMED.forEach(k => { mkLabel('small:' + k, 'note', SB.names[k].replace(/^\d+ /, ''), () => setFocus('small:' + k, true)); const l = LB['small:' + k]; l.style.color = '#c8d2d8'; l.style.pointerEvents = 'auto'; l.style.cursor = 'pointer'; });
  const SB_CLASS = ['main-belt asteroid', 'Jupiter Trojan', 'centaur', 'trans-Neptunian object', 'near-Earth asteroid', 'periodic comet', 'long-period or interstellar comet'];

  // ---------- Earth satellites (two-body + J2 drift of the orbit plane) ----------
  function buildSAT(el, cls, names, n, jd) {
    const grp = c => c === 0 ? 0 : c === 1 ? 1 : c === 2 ? 2 : 3, order = [...Array(n).keys()].sort((a, b) => grp(cls[a]) - grp(cls[b]));
    const o = { n, names: [], t0: C.tFromMs((jd - 2440587.5) * 86400000), a: new Float64Array(n), e: new Float64Array(n), ci: new Float64Array(n), si: new Float64Array(n), O0: new Float64Array(n), w0: new Float64Array(n), M0: new Float64Array(n), nn: new Float64Array(n), dO: new Float64Array(n), dw: new Float64Array(n), A: new Float64Array(n * 3), B: new Float64Array(n * 3), pos: new Float32Array(n * 3), start: [0, 0, 0, 0, n], cnt: [0, 0, 0, 0] };
    order.forEach((s, k) => {
      const a = el[7 * s], e = el[7 * s + 1], i = el[7 * s + 2], p = a * (1 - e * e), f = 1.08262668e-3 * Math.pow(6378.137 / p, 2) * Math.sqrt(398600.4418 / (a * a * a)), ci = Math.cos(i);
      o.names.push(names[s]); o.a[k] = a; o.e[k] = e; o.ci[k] = ci; o.si[k] = Math.sin(i); o.O0[k] = el[7 * s + 3]; o.w0[k] = el[7 * s + 4]; o.M0[k] = el[7 * s + 5]; o.nn[k] = el[7 * s + 6];
      o.dO[k] = -1.5 * f * ci; o.dw[k] = 0.75 * f * (5 * ci * ci - 1);
      const g = grp(cls[s]); o.cnt[g]++; for (let j = g + 1; j < 4; j++) o.start[j] = k + 1;
    });
    return o;
  }
  let SAT = buildSAT(f32(CATALOG.sat.el), b64(CATALOG.sat.cls), CATALOG.sat.names.split('\n'), CATALOG.sat.n, CATALOG.sat.jd);
  let satBT = NaN;
  function satBasis(t) {
    satBT = t; const dt = t - SAT.t0;
    for (let k = 0; k < SAT.n; k++) {
      const O = SAT.O0[k] + SAT.dO[k] * dt, w = SAT.w0[k] + SAT.dw[k] * dt, cO = Math.cos(O), sO = Math.sin(O), cw = Math.cos(w), sw = Math.sin(w), ci = SAT.ci[k], si = SAT.si[k], a = SAT.a[k], b = a * Math.sqrt(1 - SAT.e[k] * SAT.e[k]);
      const px = cO * cw - sO * sw * ci, py = sO * cw + cO * sw * ci, pz = sw * si, qx = -cO * sw - sO * cw * ci, qy = -sO * sw + cO * cw * ci, qz = cw * si;
      SAT.A[3 * k] = a * px; SAT.A[3 * k + 1] = a * (CE_ * py + SE_ * pz); SAT.A[3 * k + 2] = a * (-SE_ * py + CE_ * pz);
      SAT.B[3 * k] = b * qx; SAT.B[3 * k + 1] = b * (CE_ * qy + SE_ * qz); SAT.B[3 * k + 2] = b * (-SE_ * qy + CE_ * qz);
    }
  }
  function satOne(k, t, out) {
    const e = SAT.e[k], M = (SAT.M0[k] + SAT.nn[k] * (t - SAT.t0)) % TAU; let E = M + e * Math.sin(M) * (1 + e * Math.cos(M));
    if (e > 0.02) for (let j = 0; j < 8; j++) E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E)); else E -= (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    const c = Math.cos(E) - e, s = Math.sin(E), A = SAT.A, B = SAT.B;
    out[0] = A[3 * k] * c + B[3 * k] * s; out[1] = A[3 * k + 1] * c + B[3 * k + 1] * s; out[2] = A[3 * k + 2] * c + B[3 * k + 2] * s; return out;
  }
  const mkSATG = () => [['s0', 0x6fb4ff, 1.6], ['s1', 0xffe2a0, 1.9], ['s2', 0xff9a66, 1.8], ['s3', 0x858d96, 1.3]].map((g, j) => { const p = mkPoints(0, g[2], g[1]); p.geometry.setAttribute('position', new THREE.BufferAttribute(SAT.pos.subarray(SAT.start[j] * 3, SAT.start[j + 1] * 3), 3)); return { key: g[0], pts: p, a: SAT.start[j], b: SAT.start[j + 1] }; });
  let SATG = mkSATG();
  const tmp3 = [0, 0, 0]; let satsDrawn = false;
  function updateSats(t) {
    if (!(Math.abs(t - satBT) < 300)) satBasis(t);
    for (const g of SATG) { if (!view[g.key]) continue; for (let k = g.a; k < g.b; k++) { satOne(k, t, tmp3); SAT.pos[3 * k] = tmp3[0]; SAT.pos[3 * k + 1] = tmp3[1]; SAT.pos[3 * k + 2] = tmp3[2]; } g.pts.geometry.attributes.position.needsUpdate = true; }
  }
  const SAT_CLASS = ['Starlink satellite', 'satellite', 'spent rocket stage', 'debris or unidentified object'];

  // ---------- heliosphere and the probes leaving it ----------
  const dirLL = (lon, lat) => [Math.cos(lat * D2R) * Math.cos(lon * D2R), Math.cos(lat * D2R) * Math.sin(lon * D2R), Math.sin(lat * D2R)];
  const NOSE = dirLL(255.4, 5.2);
  const shellMat = (color, op) => new THREE.ShaderMaterial({
    uniforms: { uCol: { value: new THREE.Color(color) }, uOp: { value: op } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
    vertexShader: `
      #include <common>
      #include <logdepthbuf_pars_vertex>
      varying vec3 vVN; varying vec3 vVP;
      void main(){ vVN = normalize(normalMatrix*normal); vec4 mv = modelViewMatrix*vec4(position,1.0); vVP = mv.xyz; gl_Position = projectionMatrix*mv;
        #include <logdepthbuf_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <logdepthbuf_pars_fragment>
      uniform vec3 uCol; uniform float uOp; varying vec3 vVN; varying vec3 vVP;
      void main(){
        #include <logdepthbuf_fragment>
        float rim = pow(1.0 - abs(dot(normalize(vVN), normalize(vVP))), 2.2); gl_FragColor = vec4(uCol*(rim*uOp + 0.004), 1.0); }`
  });
  const shock = new THREE.Mesh(sphere, shellMat(0xf2bb62, .17)), pause = new THREE.Mesh(sphere, shellMat(0x7fd0ff, .2));
  shock.scale.setScalar(90 * AU); pause.scale.set(121 * AU, 121 * AU, 121 * AU * 1.9); pause.quaternion.setFromUnitVectors(ZAX, new THREE.Vector3(NOSE[0], NOSE[1], NOSE[2]));
  [shock, pause].forEach(m => { m.frustumCulled = false; scene.add(m); });
  mkLabel('shock', 'note', 'termination shock · ~90 au'); LB.shock.style.color = '#f2bb62'; mkLabel('pause', 'note', 'heliopause · ~120 au at the nose'); LB.pause.style.color = '#7fd0ff';
  // straight-line coast from published distance, speed and heading (approximate)
  const PROBE_T0 = C.tFromMs(Date.UTC(2026, 10, 14));
  const PROBES = [['Voyager 1', 173.8, 3.57, 255.5, 35.0], ['Voyager 2', 145.3, 3.24, 289.8, -37.5], ['Pioneer 10', 142.0, 2.54, 78.5, 3.0], ['Pioneer 11', 120.0, 2.37, 283.0, 14.0], ['New Horizons', 66.0, 2.90, 291.0, 2.0]].map((p, k) => {
    const o = { name: p[0], r0: p[1], v: p[2], dir: dirLL(p[3], p[4]), line: mkLine(2, 0x8fe0f0, .35) }; mkLabel('probe:' + k, 'ship', p[0], () => setFocus('probe:' + k, true)); return o;
  });
  const probeR = (p, t) => Math.max(5, p.r0 + p.v * (t - PROBE_T0) / (365.25 * DAY)) * AU;

  // ---------- hover and pick ----------
  const tip = $('tip'), pm = new THREE.Matrix4(); let hover = null, mouse = null, downAt = null;
  function scan(arr, a, b, off, best, kind) {
    const e = pm.elements, mx = mouse[0], my = mouse[1];
    for (let k = a; k < b; k++) {
      const x = arr[3 * k] + off[0], y = arr[3 * k + 1] + off[1], z = arr[3 * k + 2] + off[2], w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (w <= 0) continue;
      const sx = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2 * W - mx; if (sx > 7 || sx < -7) continue;
      const sy = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2 * H - my, d = sx * sx + sy * sy;
      if (d < best.d) { best.d = d; best.kind = kind; best.k = k; }
    }
  }
  const moonW = new Float32Array(MOONS.length * 3);
  function doHover(pS, pE) {
    if (!mouse) { tip.style.display = 'none'; hover = null; return; }
    pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const best = { d: 49, kind: null, k: -1 };
    if (view.moons) scan(moonPts.geometry.attributes.position.array, 0, MOONS.length, [0, 0, 0], best, 'moon');
    if (satsDrawn) for (const g of SATG) if (view[g.key]) scan(SAT.pos, g.a, g.b, C.sub(pE, O), best, 'sat');
    for (const g of SBG) if (view[g.key]) scan(SB.pos, g.a, g.b, C.sub(pS, O), best, 'small');
    hoverGeo(best);
    if (!best.kind) { tip.style.display = 'none'; hover = null; canvas.style.cursor = ''; return; }
    hover = best.kind + ':' + best.k; let h;
    if (best.kind.startsWith('geo:')) { tip.innerHTML = geoTip(hover) + '<br><span class="dim">click for details</span>'; tip.style.display = 'block'; tip.style.transform = `translate(${Math.min(W - 280, mouse[0] + 14)}px,${Math.min(H - 90, mouse[1] + 14)}px)`; canvas.style.cursor = 'pointer'; return; }
    if (best.kind === 'moon') { const m = MOONS[best.k]; h = `<b>${m.name}</b> · moon of ${BN[m.par]}<br>${fmt(C.len(m.rel))} km from it · ${fmt(2 * m.r)} km wide · one orbit in ${dur(m.P * DAY)}`; }
    else if (best.kind === 'sat') { const k = best.k, r = Math.hypot(SAT.pos[3 * k], SAT.pos[3 * k + 1], SAT.pos[3 * k + 2]), g = SATG.findIndex(q => k >= q.a && k < q.b); h = `<b>${SAT.names[k] || 'unnamed object'}</b> · ${SAT_CLASS[g]}<br>${fmt(r - RAD[1])} km up · one orbit in ${dur(TAU / SAT.nn[k])}`; }
    else { const k = best.k, r = Math.hypot(SB.pos[3 * k], SB.pos[3 * k + 1], SB.pos[3 * k + 2]); h = `<b>${SB.names[k]}</b> · ${SB_CLASS[SB.cls[k]]}<br>${fmt(r / AU, 2)} au from the Sun` + (SB.e[k] < 1 ? ` · orbit ${fmt(Math.pow(SB.q[k] / (1 - SB.e[k]) / AU, 1.5), 1)} yr` : ' · not bound to the Sun'); }
    tip.innerHTML = h + '<br><span class="dim">click to follow</span>'; tip.style.display = 'block'; tip.style.transform = `translate(${Math.min(W - 280, mouse[0] + 14)}px,${Math.min(H - 90, mouse[1] + 14)}px)`; canvas.style.cursor = 'pointer';
  }
  canvas.addEventListener('pointermove', e => { mouse = e.pointerType === 'mouse' && !e.buttons ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointerleave', () => { mouse = null; });
  canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => { if (downAt && Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) < 5) { if (hover && hover.startsWith('geo:')) geoClick(hover); else if (hover) setFocus(hover, true); else earthClick(e.clientX, e.clientY); } downAt = null; });

  // ---------- search by name across every catalogue ----------
  function findObject(q) {
    q = q.trim().toLowerCase(); if (q.length < 2) return null;
    const match = (names, pre) => { let part = -1; for (let k = 0; k < names.length; k++) { const n = names[k].toLowerCase(); if (n === q || n.replace(/^\d+ /, '') === q) return pre + k; if (part < 0 && (n.startsWith(q) || n.includes(' ' + q) || n.includes('(' + q) || n.includes('/' + q))) part = k; } return part >= 0 ? pre + part : null; };
    if (q === 'iss' || q === 'space station') q = 'iss (zarya)';
    const exact = (names, pre) => { const k = names.findIndex(n => n.toLowerCase() === q || n.toLowerCase().replace(/^\d+ /, '') === q); return k >= 0 ? pre + k : null; };
    return exact(PROBES.map(p => p.name), 'probe:') || exact(MOONS.map(m => m.name), 'moon:') || exact(SB.names, 'small:') || exact(SAT.names, 'sat:') || match(PROBES.map(p => p.name), 'probe:') || match(MOONS.map(m => m.name), 'moon:') || match(SB.names, 'small:') || match(SAT.names, 'sat:');
  }
  function describe(key) {
    const [kind, ks] = key.split(':'), k = +ks;
    if (kind === 'moon') { const m = MOONS[k]; return `<b>${m.name}</b>, a moon of ${BN[m.par]}: ${fmt(2 * m.r)} km wide, orbiting every ${dur(m.P * DAY)}.`; }
    if (kind === 'sat') { const p = satOne(k, sim.t, [0, 0, 0]); return `<b>${SAT.names[k]}</b>: ${fmt(C.len(p) - RAD[1])} km above Earth, one orbit every ${dur(TAU / SAT.nn[k])}. Position is extrapolated from tracking data of ${utc(SAT.t0).slice(0, 10)}.`; }
    if (kind === 'small') { const r = C.len(smallHelio(k, sim.t)); return `<b>${SB.names[k]}</b>, a ${SB_CLASS[SB.cls[k]]}: now ${fmt(r / AU, 2)} au from the Sun.`; }
    const p = PROBES[k]; return `<b>${p.name}</b>: about ${fmt(probeR(p, sim.t) / AU, 1)} au from the Sun, leaving at ${fmt(p.v * AU / (365.25 * DAY), 1)} km/s (approximate straight-line track).`;
  }
  function extraFocus(f) {                         // focus targets beyond the gravitating bodies
    const [kind, ks] = f.split(':'), k = +ks;
    if (kind === 'moon' && MOONS[k]) { const m = MOONS[k]; return { p: C.add(C.pos(sim, m.par), moonRel(m, sim.t)), min: Math.max(30, m.r * 2.6), def: Math.max(400, m.r * 9) }; }
    if (kind === 'sat' && k < SAT.n) { if (!(Math.abs(sim.t - satBT) < 300)) satBasis(sim.t); return { p: C.add(C.pos(sim, 1), satOne(k, sim.t, [0, 0, 0])), min: 40, def: 2.2e4 }; }
    if (kind === 'small' && k < SB.n) return { p: C.add(C.pos(sim, 0), smallHelio(k, sim.t)), min: 2e4, def: 2.5e8 };
    if (kind === 'probe' && PROBES[k]) return { p: C.add(C.pos(sim, 0), C.mul(PROBES[k].dir, probeR(PROBES[k], sim.t))), min: 1e5, def: 6e9 };
    return null;
  }
  mkLabel('pick', 'note', ''); LB.pick.style.color = '#fff';

  // ---------- per-frame update ----------
  let ssFrame = 0;
  function updateSolar(pS, pE, camW, pxPerKm) {
    const L = view.labels, t = sim.t, fIdx = view.focus in bodyIdx ? bodyIdx[view.focus] : view.focus.startsWith('moon:') ? MOONS[+view.focus.slice(5)].par : -1, sunScr = [0, 0];
    tmpV.set(pS[0] - O[0], pS[1] - O[1], pS[2] - O[2]).project(cam); sunScr[0] = (tmpV.x + 1) / 2 * W; sunScr[1] = (1 - tmpV.y) / 2 * H;
    for (let i = 3; i < C.NB; i++) {
      const pl = planets[i], p = C.pos(sim, i); setPos(pl.mesh, p); V3(pl.u.uSun, C.sub(pS, p)); M3(pl.u.uFrame, planetFrame(i, t));
      pl.orbit.visible = view.orbits; if (view.orbits) setLine(pl.orbit, orbitAround(C.elements(C.sub(p, pS), C.relv(sim, i, 0), GM[0] + GM[i]), pS));
      const key = BN[i].toLowerCase(), px = RAD[i] * pxPerKm(C.len(C.sub(camW, p)));
      tmpV.set(p[0] - O[0], p[1] - O[1], p[2] - O[2]).project(cam); const sx = (tmpV.x + 1) / 2 * W, sy = (1 - tmpV.y) / 2 * H;
      place(key, p, L && (i === fIdx || Math.hypot(sx - sunScr[0], sy - sunScr[1]) > 26), px);
      if (i === 7) { setPos(ring, p); ring.quaternion.setFromUnitVectors(ZAX, tmpV.set(pFrame0[7][2][0], pFrame0[7][2][1], pFrame0[7][2][2])); V3(uRing.uSunDir, C.sub(pS, p)); }
    }
    // moons
    moonMesh.visible = moonPts.visible = view.moons; moonOrb.visible = view.moons && view.orbits && fIdx >= 5;
    const mp = moonPts.geometry.attributes.position.array, orb = [];
    for (let k = 0; k < MOONS.length; k++) {
      const m = MOONS[k], pp = C.pos(sim, m.par); m.rel = moonRel(m, t); const w = C.add(pp, m.rel); m.w = w;
      const x = w[0] - O[0], y = w[1] - O[1], z = w[2] - O[2]; moonW[3 * k] = x; moonW[3 * k + 1] = y; moonW[3 * k + 2] = z; const near = m.par === fIdx; mp[3 * k] = near ? x : 1e16; mp[3 * k + 1] = y; mp[3 * k + 2] = z;
      dummy.position.set(x, y, z); dummy.scale.setScalar(m.r); dummy.updateMatrix(); moonMesh.setMatrixAt(k, dummy.matrix);
      if (m.major) { let show = L && view.moons && m.par === fIdx; if (show) { const sep = C.len(m.rel) * pxPerKm(C.len(C.sub(camW, w))); show = sep > 18 || view.focus === 'moon:' + k; } place('moon:' + k, w, show, m.r * pxPerKm(C.len(C.sub(camW, w)))); }
      if (moonOrb.visible && m.par === fIdx) for (let j = 0; j < 96; j++) orb.push(C.add(pp, m.orb[j]), C.add(pp, m.orb[j + 1]));
    }
    if (view.moons) { moonPts.geometry.attributes.position.needsUpdate = true; moonMesh.instanceMatrix.needsUpdate = true; moonMesh.material.uniforms.uSunPos.value.set(pS[0] - O[0], pS[1] - O[1], pS[2] - O[2]); }
    if (moonOrb.visible) setLine(moonOrb, orb);
    // small bodies
    updateSmall(t);
    for (const g of SBG) { g.pts.visible = view[g.key]; setPos(g.pts, pS); }
    for (const k of SB_NAMED) { const g = SBG.find(q => k >= q.a && k < q.b), on = L && view[g.key] && (view.dist > 2.5e8 || view.focus === 'small:' + k); place('small:' + k, on ? C.add(pS, [SB.pos[3 * k], SB.pos[3 * k + 1], SB.pos[3 * k + 2]]) : pS, on, 0); }
    // satellites
    const ePx = RAD[1] * pxPerKm(C.len(C.sub(camW, pE))); satsDrawn = view.scale === 1 && (ePx > 5 || view.focus.startsWith('sat:')) && (view.s0 || view.s1 || view.s2 || view.s3);
    if (satsDrawn) updateSats(t);
    for (const g of SATG) { g.pts.visible = satsDrawn && view[g.key]; setPos(g.pts, pE); }
    // heliosphere + probes
    shock.visible = pause.visible = view.helio; setPos(shock, pS); setPos(pause, C.add(pS, C.mul(NOSE, -121 * AU * 0.9)));
    const far = view.dist > 4e9; place('shock', C.add(pS, C.mul(dirLL(200, 0), 90 * AU)), L && view.helio && far, 0); place('pause', C.add(pS, C.mul(NOSE, 121 * AU)), L && view.helio && far, 0);
    PROBES.forEach((p, k) => { const w = C.add(pS, C.mul(p.dir, probeR(p, t))), on = view.helio && (view.dist > 1.5e9 || view.focus === 'probe:' + k); p.line.visible = on; if (on) setLine(p.line, [C.add(pS, C.mul(p.dir, 5 * AU)), w]); place('probe:' + k, w, L && on, 0); });
    // follow marker for a picked catalogue object
    const pk = /^(sat|small):/.test(view.focus); if (pk) { const k = +view.focus.split(':')[1]; LB.pick.lastChild.textContent = view.focus[1] === 'a' ? SAT.names[k] : SB.names[k]; } place('pick', focusPos(), pk, 0);
    if ((ssFrame++ & 3) === 0) doHover(pS, pE);
  }

  // ================================================================== Earth in detail
  const GEO = window.GEO || null, MAXT = renderer.capabilities.maxTextureSize, ANISO = renderer.capabilities.getMaxAnisotropy();
  function loadTex(url, cb, o) { o = o || {}; new THREE.TextureLoader().load(url, t => { t.wrapS = o.clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping; t.generateMipmaps = !o.nomip; t.minFilter = o.nomip ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.anisotropy = ANISO; cb(t); }, undefined, () => {}); }
  const eTex = {};
  function applyImagery() { const t = view.img === 'terr' ? (eTex.terr || eTex.sat) : eTex.sat; if (t) { uEarth.uTex.value = t; uEarth.uReal.value = 1; } }
  function loadTerrain() {
    if (eTex.req) return; eTex.req = 1; loadTex('earth/terr4k.jpg', t => { eTex.terr = t; applyImagery(); });
    if (MAXT >= 8192 && window.innerWidth > 820) { loadTex('earth/terrW.jpg', t => { eTex.tw = t; }, { clamp: 1, nomip: 1 }); loadTex('earth/terrE.jpg', t => { eTex.te = t; }, { clamp: 1, nomip: 1 }); }
  }
  loadTex(MAXT >= 5400 ? 'earth/day.jpg' : 'earth/day4k.jpg', t => { eTex.sat = t; applyImagery(); });
  loadTex('earth/night.jpg', t => { uEarth.uNight.value = t; uEarth.uHas.value.x = 1; });
  loadTex('earth/brc.jpg', t => { uEarth.uBRC.value = t; uEarth.uHas.value.y = 1; });
  loadTex('earth/normal.jpg', t => { uEarth.uNrm.value = t; uEarth.uHas.value.z = 1; });
  loadTex('earth/moon.jpg', t => { uMoon.uTex.value = t; uMoon.uGain.value = 1.9; });
  ['mercury', 'venus', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune', 'pluto'].forEach((n, j) => loadTex('earth/' + n + '.jpg', t => { planets[j + 3].u.uTex.value = t; }));

  // ---------- Earth-fixed overlay group ----------
  const eGroup = new THREE.Group(); eGroup.matrixAutoUpdate = false; scene.add(eGroup);
  const llv = (lon, lat, r) => { const a = lon * D2R, b = lat * D2R, c = Math.cos(b) * r; return [c * Math.cos(a), c * Math.sin(a), Math.sin(b) * r]; };
  const dec = a => { const o = new Float32Array(a.length); let x = 0, y = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; y += a[i + 1]; o[i] = x / 100; o[i + 1] = y / 100; } return o; };
  function geoLines(polys, r, color, opacity) {
    let n = 0; polys.forEach(p => { n += Math.max(0, p.length / 2 - 1); }); const arr = new Float32Array(n * 6); let k = 0;
    for (const p of polys) for (let i = 0; i + 3 < p.length; i += 2) { if (Math.abs(p[i] - p[i + 2]) > 180) continue; arr.set(llv(p[i], p[i + 1], r), k); arr.set(llv(p[i + 2], p[i + 3], r), k + 3); k += 6; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr.subarray(0, k), 3));
    const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })); l.frustumCulled = false; eGroup.add(l); return l;
  }
  function geoPoints(list, r, size, color, colors) {
    const arr = new Float32Array(list.length * 3); list.forEach((p, i) => arr.set(llv(p[0], p[1], r), 3 * i));
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(arr, 3)); if (colors) g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const p = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, color, vertexColors: !!colors, transparent: true, depthWrite: false })); p.frustumCulled = false; eGroup.add(p); return { pts: p, arr, n: list.length };
  }
  const EL = {}, CT = [];                                  // layers, countries
  if (GEO) {
    GEO.countries.forEach(c => { const rings = c[7].map(dec), bb = [180, 90, -180, -90]; rings.forEach(r => { for (let i = 0; i < r.length; i += 2) { bb[0] = Math.min(bb[0], r[i]); bb[2] = Math.max(bb[2], r[i]); bb[1] = Math.min(bb[1], r[i + 1]); bb[3] = Math.max(bb[3], r[i + 1]); } }); CT.push({ name: c[0], lon: c[1], lat: c[2], pop: c[3], cont: c[4], sub: c[5], rank: c[6], rings, bb, v: llv(c[1], c[2], 1) }); });
    EL.borders = geoLines([].concat(...CT.map(c => c.rings)), 1.0009, 0xf4e6c0, .55);
    EL.states = geoLines(GEO.states.map(dec), 1.0008, 0xf4e6c0, .22);
    EL.rivers = geoLines(GEO.rivers.map(dec), 1.0007, 0x6fc3ff, .6);
    EL.plates = geoLines(GEO.plates.map(dec), 1.0011, 0xff7a4a, .85);
    const grat = [], spec = []; for (let lon = -180; lon < 180; lon += 15) { const l = []; for (let lat = -88; lat <= 88; lat += 2) l.push(lon, lat); grat.push(l); }
    const par = lat => { const l = []; for (let lon = -180; lon <= 180; lon += 2) l.push(lon, lat); return l; };
    for (let lat = -75; lat <= 75; lat += 15) if (lat) grat.push(par(lat)); [0, 23.44, -23.44, 66.56, -66.56].forEach(l => spec.push(par(l)));
    EL.grat = geoLines(grat, 1.0006, 0x8fe0f0, .16); EL.grat2 = geoLines(spec, 1.0006, 0xf2bb62, .45);
    EL.cities = geoPoints(GEO.cities.map(c => [c[1], c[2]]), 1.001, 2.2, 0xffedc2);
    EL.air = geoPoints(GEO.airports.map(a => [a[4], a[5]]), 1.0012, 2.6, 0x9fe8ff);
    EL.volc = geoPoints(GEO.volcanoes.map(v => [v[3], v[4]]), 1.0013, 4.2, 0xff5b3a);
    EL.peaks = geoPoints(GEO.peaks.map(p => [p[1], p[2]]), 1.0013, 3.4, 0xffffff);
    const nq = GEO.quakes.length / 4, qc = new Float32Array(nq * 3), ql = []; for (let i = 0; i < nq; i++) { const m = GEO.quakes[4 * i + 2] / 10, s = Math.min(1, (m - 5.5) / 2.5); ql.push([GEO.quakes[4 * i] / 100, GEO.quakes[4 * i + 1] / 100]); qc.set([1, 0.85 - 0.6 * s, 0.25 - 0.2 * s], 3 * i); }
    EL.quake = geoPoints(ql, 1.001, 2.4, 0xffffff, qc);
    EL.routes = geoLines([], 1, 0x9fe8ff, .5); EL.track = geoLines([], 1, 0xffffff, .9);
  }
  function setGeoLine(l, segs) { const arr = new Float32Array(segs.length * 3); segs.forEach((p, i) => arr.set(p, 3 * i)); l.geometry.setAttribute('position', new THREE.BufferAttribute(arr, 3)); }
  const lSatOrbit = mkLine(130, 0xffffff, .55);

  // ---------- place lookup ----------
  function countryAt(lon, lat) {
    for (const c of CT) { if (lon < c.bb[0] || lon > c.bb[2] || lat < c.bb[1] || lat > c.bb[3]) continue; let ins = false;
      for (const r of c.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const yi = r[i + 1], yj = r[j + 1]; if ((yi > lat) !== (yj > lat) && lon < (r[j] - r[i]) * (lat - yi) / (yj - yi) + r[i]) ins = !ins; }
      if (ins) return c; }
    return null;
  }
  const gcKm = (lon1, lat1, lon2, lat2) => Math.acos(Math.max(-1, Math.min(1, C.dot(llv(lon1, lat1, 1), llv(lon2, lat2, 1))))) * RAD[1];
  function nearestCity(lon, lat) { let best = null, bd = 1e9; for (const c of GEO.cities) { if (Math.abs(c[2] - lat) > 12) continue; const d = gcKm(lon, lat, c[1], c[2]); if (d < bd) { bd = d; best = c; } } return best && { c: best, d: bd }; }
  let placeSel = null;
  const dms = (v, p, n) => fmt(Math.abs(v), 3) + '° ' + (v >= 0 ? p : n);
  function openPlace(lon, lat, title, extra) { placeSel = { lon, lat, title, extra: extra || '' }; uEarth.uPin.value.set(...llv(lon, lat, 1)); $('place').hidden = false; placeInfo(); }
  function placeInfo() {
    if (!placeSel || !GEO) return; const { lon, lat } = placeSel, ct = countryAt(lon, lat), nc = nearestCity(lon, lat), n = C.sitePos(sim.t, lat, lon);
    const sunAlt = Math.asin(C.dot(n, C.unit(C.rel(sim, 0, 1)))) / D2R, moonAlt = Math.asin(C.dot(n, C.unit(C.rel(sim, 2, 1)))) / D2R;
    const ms = C.msFromT(sim.t) + lon / 15 * 3600000, lt = new Date(ms).toISOString().slice(11, 16), sky = sunAlt > 0 ? 'day' : sunAlt > -6 ? 'twilight' : sunAlt > -18 ? 'dusk or dawn' : 'night';
    const z = 12, g = `${lat.toFixed(5)},${lon.toFixed(5)}`;
    $('placeBody').innerHTML = `<b>${placeSel.title || (ct ? ct.name : 'Open ocean')}</b>${placeSel.extra}
      <table class="kv">${kv([['Position', dms(lat, 'N', 'S') + ', ' + dms(lon, 'E', 'W')], ['Country', ct ? ct.name : '—'], nc ? ['Nearest city', nc.c[0] + (nc.d > 5 ? ' · ' + fmt(nc.d) + ' km' : '')] : null, ['Local solar time', lt + ' · ' + sky], ['Sun', fmt(Math.abs(sunAlt), 1) + '° ' + (sunAlt >= 0 ? 'above' : 'below') + ' horizon'], ['Moon', fmt(Math.abs(moonAlt), 1) + '° ' + (moonAlt >= 0 ? 'above' : 'below') + ' horizon']].filter(Boolean))}</table>
      <p class="note">For street level, open this exact spot in:</p>
      <div class="row"><a class="btn" target="_blank" rel="noopener" href="https://earth.google.com/web/@${g},0a,20000d,35y,0h,0t,0r">Google Earth</a><a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/@${g},${z}z/data=!3m1!1e3">Google Maps</a><a class="btn" target="_blank" rel="noopener" href="https://www.openstreetmap.org/#map=${z}/${lat.toFixed(4)}/${lon.toFixed(4)}">OpenStreetMap</a></div>`;
  }
  $('placeX').onclick = () => { placeSel = null; $('place').hidden = true; uEarth.uPinR.value = 0; if (EL.routes) setGeoLine(EL.routes, []); };
  function setFrame(v) {                                   // keep the view direction when the camera frame changes
    if (v === view.frame) return; const B = camBasis(), d = sph(view.az, view.el), w = [B[0][0] * d[0] + B[1][0] * d[1] + B[2][0] * d[2], B[0][1] * d[0] + B[1][1] * d[1] + B[2][1] * d[2], B[0][2] * d[0] + B[1][2] * d[1] + B[2][2] * d[2]];
    view.frame = v; const N = camBasis(), l = [C.dot(w, N[0]), C.dot(w, N[1]), C.dot(w, N[2])]; view.az = Math.atan2(l[1], l[0]); view.el = Math.asin(Math.max(-1, Math.min(1, l[2]))); syncSegs();
  }
  function goPlace(lon, lat, altKm, title, extra) {
    setScale(1); if (view.focus !== 'earth') setFocus('earth', true); setFrame('earth'); view.az = lon * D2R; view.el = Math.max(-1.55, Math.min(1.55, lat * D2R)); view.distT = RAD[1] + (altKm || 2500);
    openPlace(lon, lat, title, extra);
  }
  function findPlace(q) {
    if (!GEO) return null; q = q.trim().toLowerCase();
    const m = q.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/); if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return { lon: +m[2], lat: +m[1], alt: 1500 };
    if (/^[a-z]{3}$/.test(q)) { const a = GEO.airports.find(a => a[0].toLowerCase() === q); if (a) return { lon: a[4], lat: a[5], alt: 600, title: a[1] + ' (' + a[0] + ')', air: GEO.airports.indexOf(a) }; }
    let best = null; for (const c of GEO.cities) if (c[0].toLowerCase() === q && (!best || c[3] > best[3])) best = c;
    if (best) return { lon: best[1], lat: best[2], alt: 900, title: best[0] + ', ' + best[5], extra: `<p class="note">City · about ${fmt(best[3])} people in the urban area</p>` };
    const ct = CT.find(c => c.name.toLowerCase() === q); if (ct) return { lon: ct.lon, lat: ct.lat, alt: Math.max(1500, Math.min(9000, (ct.bb[2] - ct.bb[0]) * 130)), title: ct.name };
    const pk = GEO.peaks.find(p => p[0].toLowerCase() === q || p[0].toLowerCase().replace(/^(mount|mt\.?) /, '') === q.replace(/^(mount|mt\.?) /, '')); if (pk) return { lon: pk[1], lat: pk[2], alt: 500, title: pk[0], extra: `<p class="note">Summit · ${fmt(pk[3])} m</p>` };
    const vo = GEO.volcanoes.find(v => v[0].toLowerCase() === q); if (vo) return { lon: vo[3], lat: vo[4], alt: 500, title: vo[0], extra: `<p class="note">${vo[2]} · ${fmt(vo[5])} m · ${vo[1]}</p>` };
    const se = GEO.seas.find(s => s[0].toLowerCase() === q); if (se) return { lon: se[1], lat: se[2], alt: 6000, title: se[0] };
    const pc = GEO.cities.find(c => c[0].toLowerCase().startsWith(q) && q.length > 3); if (pc) return { lon: pc[1], lat: pc[2], alt: 900, title: pc[0] + ', ' + pc[5] };
    return null;
  }
  function flyTo(p) { goPlace(p.lon, p.lat, p.alt, p.title, p.extra); if (p.air !== undefined) showRoutes(p.air); return `Flying to <b>${p.title || fmt(p.lat, 2) + '°, ' + fmt(p.lon, 2) + '°'}</b>. The camera now turns with the ground; switch the frame under View to change that.`; }
  let adj = null;
  function showRoutes(k) {
    if (!adj) { adj = GEO.airports.map(() => []); for (let i = 0; i < GEO.routes.length; i += 2) { adj[GEO.routes[i]].push(GEO.routes[i + 1]); adj[GEO.routes[i + 1]].push(GEO.routes[i]); } }
    const a = GEO.airports[k], va = llv(a[4], a[5], 1), segs = [];
    for (const j of adj[k]) { const b = GEO.airports[j], vb = llv(b[4], b[5], 1), ang = Math.acos(Math.max(-1, Math.min(1, C.dot(va, vb)))), sn = Math.sin(ang) || 1; let prev = null;
      for (let s = 0; s <= 24; s++) { const f = s / 24, w1 = Math.sin((1 - f) * ang) / sn, w2 = Math.sin(f * ang) / sn, r = 1.003 + 0.05 * Math.min(1, ang) * Math.sin(Math.PI * f), p = [(va[0] * w1 + vb[0] * w2) * r, (va[1] * w1 + vb[1] * w2) * r, (va[2] * w1 + vb[2] * w2) * r]; if (prev) segs.push(prev, p); prev = p; } }
    setGeoLine(EL.routes, segs); return adj[k].length;
  }
  function geoClick(key) {
    const [, layer, ks] = key.split(':'), k = +ks;
    if (layer === 'cities') { const c = GEO.cities[k]; openPlace(c[1], c[2], c[0] + ', ' + c[5], `<p class="note">${c[6] ? 'Capital city' : 'City'} · about ${fmt(c[3])} people in the urban area</p>`); }
    if (layer === 'air') { const a = GEO.airports[k], n = showRoutes(k); openPlace(a[4], a[5], a[1] + ' (' + a[0] + ')', `<p class="note">${a[2]}, ${a[3]} · ${fmt(a[6] * 0.3048)} m above sea level · direct routes to ${n} airports are drawn</p>`); }
    if (layer === 'volc') { const v = GEO.volcanoes[k]; openPlace(v[3], v[4], v[0], `<p class="note">${v[2]} · summit ${fmt(v[5])} m · ${v[1]}</p>`); }
    if (layer === 'peaks') { const p = GEO.peaks[k]; openPlace(p[1], p[2], p[0], `<p class="note">Summit · ${fmt(p[3])} m</p>`); }
    if (layer === 'quake') { const q = GEO.quakes; openPlace(q[4 * k] / 100, q[4 * k + 1] / 100, 'Magnitude ' + (q[4 * k + 2] / 10).toFixed(1) + ' earthquake', `<p class="note">Recorded in ${q[4 * k + 3]}</p>`); }
  }
  const geoTip = key => {
    const [, layer, ks] = key.split(':'), k = +ks;
    if (layer === 'cities') { const c = GEO.cities[k]; return `<b>${c[0]}</b> · ${c[5]}<br>about ${fmt(c[3])} people`; }
    if (layer === 'air') { const a = GEO.airports[k]; return `<b>${a[0]}</b> · ${a[1]}<br>${a[2]}, ${a[3]} · ${a[7]} direct routes`; }
    if (layer === 'volc') { const v = GEO.volcanoes[k]; return `<b>${v[0]}</b> · ${v[2]}<br>${v[1]} · ${fmt(v[5])} m`; }
    if (layer === 'peaks') { const p = GEO.peaks[k]; return `<b>${p[0]}</b><br>${fmt(p[3])} m`; }
    const q = GEO.quakes; return `<b>Magnitude ${(q[4 * k + 2] / 10).toFixed(1)} earthquake</b><br>${q[4 * k + 3]}`;
  };

  // ---------- place-name labels (pooled) ----------
  const POOL = []; for (let i = 0; i < 90; i++) { const d = document.createElement('div'); d.className = 'lb geo'; d.style.display = 'none'; $('labels').appendChild(d); POOL.push(d); }
  const cityV = GEO ? GEO.cities.map(c => llv(c[1], c[2], 1)) : [], seaV = GEO ? GEO.seas.map(s => llv(s[1], s[2], 1)) : [];
  let labelSet = [], labelT = 0;
  function pickLabels(cam, alt) {
    const out = [], cosH = RAD[1] / (RAD[1] + alt) + 0.04, vis = v => v[0] * cam[0] + v[1] * cam[1] + v[2] * cam[2] > cosH;
    const cr = alt > 15000 ? 2 : alt > 7000 ? 3 : alt > 3500 ? 5 : 8; if (alt > 700) for (const c of CT) if (c.rank <= cr && vis(c.v) && out.length < 26) out.push({ t: c.name, v: c.v, cls: 'gc' });
    const sr = alt > 12000 ? 1 : alt > 6000 ? 3 : 6; let ns = 0; if (alt > 2000) GEO.seas.forEach((s, i) => { if (s[3] <= sr && vis(seaV[i]) && ns < 10) { ns++; out.push({ t: s[0], v: seaV[i], cls: 'gs' }); } });
    const mr = alt > 20000 ? -1 : alt > 12000 ? 0 : alt > 7000 ? 1 : alt > 4000 ? 2 : alt > 2500 ? 3 : alt > 1500 ? 5 : alt > 800 ? 7 : 10;
    for (let i = 0; i < GEO.cities.length && out.length < 88; i++) { const c = GEO.cities[i]; if (c[4] > mr) break; if (vis(cityV[i])) out.push({ t: c[0], v: cityV[i], cls: c[6] ? 'gk' : 'gt' }); }
    return out;
  }

  // ---------- load newer satellite tracking data (TLE text) ----------
  function importTLE(text) {
    const L = text.split(/\r?\n/).map(s => s.trimEnd()), rows = [];
    for (let i = 0; i < L.length - 1; i++) {
      if (L[i][0] !== '1' || L[i + 1][0] !== '2' || L[i].length < 60 || L[i + 1].length < 63) continue; const l1 = L[i], l2 = L[i + 1], nm = i > 0 && !/^[12] /.test(L[i - 1]) ? L[i - 1].replace(/^0 /, '').trim() : 'NORAD ' + l1.slice(2, 7).trim();
      const yy = +l1.slice(18, 20), jd = Date.UTC(yy < 57 ? 2000 + yy : 1900 + yy, 0, 1) / 86400000 + 2440587.5 + (+l1.slice(20, 32)) - 1;
      const inc = +l2.slice(8, 16) * D2R, O = +l2.slice(17, 25) * D2R, e = +('0.' + l2.slice(26, 33).trim()), w = +l2.slice(34, 42) * D2R, M = +l2.slice(43, 51) * D2R, n = +l2.slice(52, 63) * TAU / 86400;
      if (!(n > 0) || !(e < 0.95) || isNaN(jd + inc + O + w + M)) continue;
      const MU = 398600.4418, k2 = 1.08262668e-3 / 2 * 6378.137 * 6378.137, c = Math.cos(inc), b = Math.pow(1 - e * e, 1.5), a1 = Math.cbrt(MU / (n * n)), d1 = 1.5 * k2 * (3 * c * c - 1) / (a1 * a1 * b), a0 = a1 * (1 - d1 / 3 - d1 * d1 - 134 / 81 * d1 * d1 * d1), d0 = 1.5 * k2 * (3 * c * c - 1) / (a0 * a0 * b), a = a0 / (1 - d0);
      if (a * (1 - e) < 6378.137 + 90) continue; const U = nm.toUpperCase();
      rows.push({ jd, a, e, inc, O, w, M, n, n0: n / (1 + d0), cls: U.startsWith('STARLINK') ? 0 : / R\/B/.test(U) ? 2 : / DEB/.test(U) ? 3 : 1, nm }); i++;
    }
    if (rows.length < 1) return say('That file did not contain any satellite orbit data in TLE format (pairs of lines starting with 1 and 2).');
    const eps = rows.map(r => r.jd).sort((x, y) => x - y), T0 = eps[eps.length >> 1], el = new Float32Array(rows.length * 7), cls = new Uint8Array(rows.length);
    rows.forEach((r, k) => { const dt = (T0 - r.jd) * 86400, p = r.a * (1 - r.e * r.e), f = 1.08262668e-3 * Math.pow(6378.137 / p, 2) * r.n0, ci = Math.cos(r.inc);
      el.set([r.a, r.e, r.inc, C.wrap(r.O - 1.5 * f * ci * dt), C.wrap(r.w + 0.75 * f * (5 * ci * ci - 1) * dt), C.wrap(r.M + r.n * dt), r.n], 7 * k); cls[k] = r.cls; });
    if (view.focus.startsWith('sat:')) setFocus('earth');
    SATG.forEach(g => { scene.remove(g.pts); g.pts.geometry.dispose(); }); SAT = buildSAT(el, cls, rows.map(r => r.nm), rows.length, T0); SATG = mkSATG(); satBT = NaN;
    say(`Loaded <b>${fmt(rows.length)}</b> objects from your file. Their tracking data is dated <b>${utc(SAT.t0).slice(0, 10)}</b>` + (Math.abs(sim.t - SAT.t0) > 14 * DAY ? ', so press <b>Now</b> if you want the clock near that date.' : '.'));
  }
  $('tleFile').onchange = e => { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => importTLE(String(r.result)); r.readAsText(f); };

  // ---------- per-frame ----------
  const gm = new THREE.Matrix4(); let eState = { px: 0, alt: 1e9, cam: [1, 0, 0], fE: null, pE: null }, trackT = 0;
  function scanGeo(layer, key, best) {
    const arr = layer.arr, e = gm.elements, mx = mouse[0], my = mouse[1], cam = eState.cam, cosH = RAD[1] / (RAD[1] + eState.alt) + 0.01;
    for (let k = 0; k < layer.n; k++) {
      const x = arr[3 * k], y = arr[3 * k + 1], z = arr[3 * k + 2]; if (x * cam[0] + y * cam[1] + z * cam[2] < cosH) continue;
      const w = e[3] * x + e[7] * y + e[11] * z + e[15]; if (w <= 0) continue;
      const sx = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w + 1) / 2 * W - mx; if (sx > 7 || sx < -7) continue;
      const sy = (1 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w) / 2 * H - my, d = sx * sx + sy * sy;
      if (d < best.d) { best.d = d; best.kind = 'geo:' + key; best.k = k; }
    }
  }
  function hoverGeo(best) {
    if (!GEO || eState.px < 150) return; gm.multiplyMatrices(pm, eGroup.matrix);
    if (view.names && eState.alt < 9000) scanGeo(EL.cities, 'cities', best);
    for (const k of ['air', 'volc', 'peaks', 'quake']) if (EL[k].pts.visible) scanGeo(EL[k], k, best);
  }
  function earthClick(cx, cy) {
    if (!GEO || eState.px < 90 || !eState.pE) return; const c = C.sub(eState.pE, O), R = RAD[1] * view.scale;
    tmpV.set(cx / W * 2 - 1, 1 - cy / H * 2, 0.5).unproject(cam); const o = [cam.position.x, cam.position.y, cam.position.z], d = C.unit([tmpV.x - o[0], tmpV.y - o[1], tmpV.z - o[2]]);
    const oc = C.sub(o, c), b = C.dot(oc, d), disc = b * b - (C.dot(oc, oc) - R * R); if (disc < 0) return;
    const hit = C.unit(C.sub(C.add(o, C.mul(d, -b - Math.sqrt(disc))), c)), bf = C.toFrame(eState.fE, hit);
    if (EL.routes) setGeoLine(EL.routes, []); openPlace(Math.atan2(bf[1], bf[0]) / D2R, Math.asin(bf[2]) / D2R, '');
  }
  function updateEarth(pE, fE, camW, ePx, now) {
    const sE = RAD[1] * view.scale, rc = C.sub(camW, pE), dist = C.len(rc), alt = (dist - sE) / view.scale, camBF = C.toFrame(fE, C.mul(rc, 1 / dist));
    eState = { px: ePx, alt, cam: camBF, fE, pE };
    const p = C.sub(pE, O); eGroup.matrix.set(fE[0][0] * sE, fE[1][0] * sE, fE[2][0] * sE, p[0], fE[0][1] * sE, fE[1][1] * sE, fE[2][1] * sE, p[1], fE[0][2] * sE, fE[1][2] * sE, fE[2][2] * sE, p[2], 0, 0, 0, 1); eGroup.matrixWorldNeedsUpdate = true;
    const split = view.img === 'terr' && eTex.tw && eTex.te && ePx > 520; uEarth.uSplit.value = split ? 1 : 0; if (split) { uEarth.uTex.value = eTex.tw; uEarth.uDayE.value = eTex.te; } else applyImagery();
    uEarth.uOpt.value.set(view.clouds ? 1 : 0, view.lights ? 1 : 0, view.relief ? 1 : 0, 0); uEarth.uCloud.value = (sim.t / (DAY * 16)) % 1;
    uEarth.uPinR.value = placeSel ? Math.max(0.0012, Math.min(0.03, alt / RAD[1] * 0.045)) : 0;
    if (!GEO) return; const near = ePx > 110;
    EL.borders.visible = near && view.borders; EL.states.visible = near && view.states && alt < 9000; EL.rivers.visible = near && view.rivers && alt < 12000; EL.plates.visible = near && view.plates; EL.grat.visible = EL.grat2.visible = near && view.grat;
    EL.cities.pts.visible = near && view.names && alt < 9000; EL.air.pts.visible = near && view.air && alt < 14000; EL.volc.pts.visible = near && view.volc; EL.peaks.pts.visible = near && view.peaks && alt < 14000; EL.quake.pts.visible = near && view.quake; EL.routes.visible = near;
    // names
    if (now - labelT > 280) { labelT = now; labelSet = near && view.names && view.labels ? pickLabels(camBF, alt) : []; }
    const cosH = RAD[1] / (RAD[1] + alt) + 0.04, occ = new Set(); let used = 0;
    for (const l of labelSet) {
      if (used >= POOL.length) break; if (l.v[0] * camBF[0] + l.v[1] * camBF[1] + l.v[2] * camBF[2] < cosH) continue;
      const w = C.fromFrame(fE, Math.asin(l.v[2]), Math.atan2(l.v[1], l.v[0])); tmpV.set(p[0] + w[0] * sE, p[1] + w[1] * sE, p[2] + w[2] * sE).project(cam); if (tmpV.z > 1 || Math.abs(tmpV.x) > 1.05 || Math.abs(tmpV.y) > 1.05) continue;
      const x = (tmpV.x + 1) / 2 * W, y = (1 - tmpV.y) / 2 * H; if (blocked(x, y)) continue; const cell = Math.round(x / 110) + ':' + Math.round(y / 20), c2 = Math.round(x / 110 + 0.5) + ':' + Math.round(y / 20); if (occ.has(cell) || occ.has(c2)) continue; occ.add(cell); occ.add(c2);
      const d = POOL[used++]; if (d._t !== l.t) { d.textContent = l.t; d._t = l.t; } if (d._c !== l.cls) { d.className = 'lb geo ' + l.cls; d._c = l.cls; } d.style.display = ''; d.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
    }
    for (let i = used; i < POOL.length; i++) if (POOL[i].style.display !== 'none') POOL[i].style.display = 'none';
    // followed satellite: orbit and ground track
    const fs = view.focus.startsWith('sat:') ? +view.focus.slice(4) : -1; lSatOrbit.visible = EL.track.visible = fs >= 0 && fs < SAT.n;
    if (lSatOrbit.visible) {
      const pts = [], e = SAT.e[fs]; for (let j = 0; j <= 128; j++) { const E = j / 128 * TAU, c = Math.cos(E) - e, s = Math.sin(E); pts.push([pE[0] + SAT.A[3 * fs] * c + SAT.B[3 * fs] * s, pE[1] + SAT.A[3 * fs + 1] * c + SAT.B[3 * fs + 1] * s, pE[2] + SAT.A[3 * fs + 2] * c + SAT.B[3 * fs + 2] * s]); } setLine(lSatOrbit, pts);
      if (now - trackT > 400) { trackT = now; const segs = [], per = TAU / SAT.nn[fs]; let prev = null; for (let j = 0; j <= 140; j++) { const tt = sim.t + j / 140 * per * 1.5, q = C.unit(C.toFrame(C.earthFrame(tt), satOne(fs, tt, [0, 0, 0]))), v = [q[0] * 1.0016, q[1] * 1.0016, q[2] * 1.0016]; if (prev) segs.push(prev, v); prev = v; } setGeoLine(EL.track, segs); }
    }
  }

  // ------------------------------------------------------------------ frame loop
  function orbitAround(el, c) { const pts = []; for (let k = -256; k <= 256; k++) { const x = k / 256, nu = el.nu + Math.PI * Math.sign(x) * Math.pow(Math.abs(x), 2.4), r = el.p / (1 + el.e * Math.cos(nu)), cn = Math.cos(nu), sn = Math.sin(nu); pts.push([c[0] + r * (el.P[0] * cn + el.Q[0] * sn), c[1] + r * (el.P[1] * cn + el.Q[1] * sn), c[2] + r * (el.P[2] * cn + el.Q[2] * sn)]); } return pts; }
  const V3 = (u, a) => u.value.set(a[0], a[1], a[2]);
  const M3 = (u, f) => u.value.set(f[0][0], f[1][0], f[2][0], f[0][1], f[1][1], f[2][1], f[0][2], f[1][2], f[2][2]);
  const setPos = (m, p) => m.position.set(p[0] - O[0], p[1] - O[1], p[2] - O[2]);
  let last = performance.now(), uiT = 0, insetRect = null;
  function frame(now) {
    requestAnimationFrame(frame);
    const dtReal = Math.min(0.1, (now - last) / 1000); last = now;
    if (playing) simAdvance(sim.t + dir * WARPS[warpIdx][0] * dtReal);

    const pS = C.pos(sim, 0), pE = C.pos(sim, 1), pM = C.pos(sim, 2), rm = C.sub(pM, pE), fE = C.earthFrame(sim.t), fM = C.moonFrame(sim.t, spin), sp = shipPos();
    { const dk = Math.exp(-dtReal * 9); for (let k = 0; k < 3; k++) view.pan[k] *= dk; }
    O = C.add(focusPos(), view.pan);
    view.distT = Math.max(view.distT, minDist()); view.dist += (view.distT - view.dist) * 0.16;
    { const B = camBasis(), d = sph(view.az, view.el); cam.up.set(B[2][0], B[2][1], B[2][2]);
      cam.position.set(view.dist * (B[0][0] * d[0] + B[1][0] * d[1] + B[2][0] * d[2]), view.dist * (B[0][1] * d[0] + B[1][1] * d[1] + B[2][1] * d[2]), view.dist * (B[0][2] * d[0] + B[1][2] * d[1] + B[2][2] * d[2])); }
    cam.near = Math.max(0.5, (view.dist - focusR() * 0.98) * 0.05, view.dist * 1e-4); cam.updateProjectionMatrix(); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
    const camW = [cam.position.x + O[0], cam.position.y + O[1], cam.position.z + O[2]];
    scene.userData.stars.position.copy(cam.position);

    // bodies
    const sE = RAD[1] * view.scale, sM = RAD[2] * view.scale;
    setPos(mSun, pS); mSun.scale.setScalar(RAD[0]); setPos(mEarth, pE); setPos(mMoon, pM); setPos(mAtm, pE);
    mEarth.scale.setScalar(sE); mMoon.scale.setScalar(sM); mAtm.scale.setScalar(sE * 1.035);
    setPos(glow, pS); const dSun = C.len(C.sub(camW, pS)); glow.scale.setScalar(Math.max(RAD[0] * 9, dSun * 0.075));
    V3(uEarth.uSun, C.sub(pS, pE)); V3(uEarth.uOcc, rm); M3(uEarth.uFrame, fE);
    V3(uMoon.uSun, C.sub(pS, pM)); V3(uMoon.uOcc, C.mul(rm, -1)); M3(uMoon.uFrame, fM);
    const ph = C.phase(sim); V3(uMoon.uEarthDir, C.unit(C.mul(rm, -1))); uMoon.uEarthshine.value = 0.055 * ph.earthLit;
    uMoon.uTint.value = view.tint ? 1 : 0; uMoon.uMark.value = view.pin ? 1 : 0;
    const siteOn = !!plan; uEarth.uSiteOn.value = siteOn ? 1 : 0; if (siteOn) V3(uEarth.uSite, C.fromFrame([[1, 0, 0], [0, 1, 0], [0, 0, 1]], plan.site.lat * D2R, plan.site.lon * D2R));

    // orbits
    lMoonOrbit.visible = lEarthOrbit.visible = view.orbits;
    if (view.orbits) {
      setLine(lMoonOrbit, orbitAround(C.elements(rm, C.relv(sim, 2, 1), GM[1] + GM[2]), pE));
      setLine(lEarthOrbit, orbitAround(C.elements(C.sub(pE, pS), C.relv(sim, 1, 0), GM[0] + GM[1]), pS));
    }
    // ship path
    lPath.visible = !!plan;
    if (plan) {
      const pts = [], path = plan.path;
      if (view.frame === 'rotating') {
        const h = C.unit(C.cross(rm, C.relv(sim, 2, 1))), x1 = C.unit(rm), y1 = C.cross(h, x1);
        for (const q of path) { const xs = C.unit(q.m), ys = C.cross(h, xs), a = C.dot(q.g, xs), b = C.dot(q.g, ys), c = C.dot(q.g, h); pts.push([pE[0] + a * x1[0] + b * y1[0] + c * h[0], pE[1] + a * x1[1] + b * y1[1] + c * h[1], pE[2] + a * x1[2] + b * y1[2] + c * h[2]]); }
      } else for (const q of path) pts.push(plan.capture && q.ph === 2 ? [pM[0] + q.g[0] - q.m[0], pM[1] + q.g[1] - q.m[1], pM[2] + q.g[2] - q.m[2]] : [pE[0] + q.g[0], pE[1] + q.g[1], pE[2] + q.g[2]]);
      setLine(lPath, pts);
    }
    // ruler, pin, axes
    lRuler.visible = view.rulers; if (view.rulers) setLine(lRuler, [pE, pM]);
    const pinTip = C.add(pM, C.mul(fM[0], sM * 1.75)); lPin.visible = view.pin; if (view.pin) setLine(lPin, [C.add(pM, C.mul(fM[0], sM)), pinTip]);
    const SX = [1, 0, 0], mk = view.marks;
    lStar.visible = gPin.visible = gStar.visible = mk;
    if (mk) {
      setLine(lStar, [C.add(pM, C.mul(SX, sM)), C.add(pM, C.mul(SX, sM * 2.5))]);
      const th = Math.atan2(rm[1], rm[0]);
      if (ghostAng === null || Math.abs(C.wrapPi(th - ghostAng)) >= Math.PI / 4) { ghostAng = th; ghosts.push({ m: rm, d: fM[0] }); if (ghosts.length > 8) ghosts.shift(); }
      const a1 = [], a2 = [];
      for (const g of ghosts) { const c = C.add(pE, g.m); a1.push(c, C.add(c, C.mul(g.d, sM * 2.2))); a2.push(c, C.add(c, C.mul(SX, sM * 2.2))); }
      setLine(gPin, a1); setLine(gStar, a2);
    }
    lAxE.visible = lAxM.visible = view.axes;
    if (view.axes) { setLine(lAxE, [C.add(pE, C.mul(fE[2], -sE * 1.7)), C.add(pE, C.mul(fE[2], sE * 1.7))]); setLine(lAxM, [C.add(pM, C.mul(fM[2], -sM * 1.7)), C.add(pM, C.mul(fM[2], sM * 1.7))]); }
    // shadow cones
    [cEU, cEP, cMU, cMP].forEach(m => m.visible = view.cones);
    if (view.cones) {
      const uE = C.unit(C.sub(pE, pS)), DE = C.len(C.sub(pE, pS)), LE = RAD[1] * DE / (RAD[0] - RAD[1]), LP = 5.6e5;
      setCone(cEU, pE, uE, RAD[1], 0, LE); setCone(cEP, pE, uE, RAD[1], RAD[1] + LP * (RAD[0] + RAD[1]) / DE, LP);
      const uM = C.unit(C.sub(pM, pS)), DM = C.len(C.sub(pM, pS)), LM = RAD[2] * DM / (RAD[0] - RAD[2]), LQ = 4.4e5;
      setCone(cMU, pM, uM, RAD[2], 0, LM); setCone(cMP, pM, uM, RAD[2], RAD[2] + LQ * (RAD[0] + RAD[2]) / DM, LQ);
    }
    // labels
    const pxPerKm = d => H / 2 / Math.tan(cam.fov * D2R / 2) / d, L = view.labels;
    place('sun', pS, L, RAD[0] * pxPerKm(dSun)); place('earth', pE, L, sE * pxPerKm(C.len(C.sub(camW, pE)))); place('moon', pM, L && (view.focus === 'moon' || C.len(rm) * pxPerKm(C.len(C.sub(camW, pM))) > 16), sM * pxPerKm(C.len(C.sub(camW, pM))));
    place('ship', sp || pE, !!sp, 0); place('pin', pinTip, L && view.pin && sM * pxPerKm(C.len(C.sub(camW, pM))) > 9, 0);
    place('site', plan ? C.add(pE, C.mul(C.sitePos(sim.t, plan.site.lat, plan.site.lon), sE)) : pE, L && !!plan && sE * pxPerKm(C.len(C.sub(camW, pE))) > 40 && C.dot(C.sitePos(sim.t, plan ? plan.site.lat : 0, plan ? plan.site.lon : 0), C.sub(camW, pE)) > 0, 0);
    place('rule', C.add(pE, C.mul(rm, 0.5)), L && view.rulers && C.len(rm) * pxPerKm(C.len(C.sub(camW, pE))) > 60, 0);
    place('star', C.add(pM, C.mul(SX, sM * 2.5)), L && mk && sM * pxPerKm(C.len(C.sub(camW, pM))) > 9, 0);

    updateSolar(pS, pE, camW, pxPerKm);
    updateEarth(pE, fE, camW, sE * pxPerKm(C.len(C.sub(camW, pE))), now);

    renderer.setScissorTest(false); renderer.setViewport(0, 0, W, H); renderer.render(scene, cam);

    // inset: true-scale telescope view
    if (!insetRect || (now - uiT > 240)) { insetRect = $('insetView').getBoundingClientRect(); insetBox = $('inset').getBoundingClientRect(); }
    if (insetRect.width > 10) {
      const spinV = view.inset === 'spin';
      if (!spinV) { mEarth.scale.setScalar(RAD[1]); mMoon.scale.setScalar(RAD[2]); }
      [lPin, lStar, lRuler, scene.userData.stars].forEach(o => spinV ? o.layers.enable(1) : o.layers.disable(1));
      const fromMoon = view.inset === 'earth', eye = fromMoon ? pM : pE, tgt = fromMoon ? pE : view.inset === 'sun' ? pS : pM;
      icam.fov = fromMoon ? 2.6 : view.inset === 'sun' ? 1.5 : 0.72; icam.updateProjectionMatrix();
      if (spinV) { const e2 = C.add(pM, C.mul(fM[2], sM * 6.2)); icam.fov = 30; icam.up.set(0, 1, 0); icam.updateProjectionMatrix(); icam.position.set(e2[0] - O[0], e2[1] - O[1], e2[2] - O[2]); icam.lookAt(pM[0] - O[0], pM[1] - O[1], pM[2] - O[2]); }
      else { icam.up.set(0, 0, 1); icam.position.set(eye[0] - O[0], eye[1] - O[1], eye[2] - O[2]); icam.lookAt(tgt[0] - O[0], tgt[1] - O[1], tgt[2] - O[2]); }
      icam.updateMatrixWorld();
      const x = insetRect.left, y = H - insetRect.bottom;
      renderer.setScissorTest(true); renderer.setScissor(x, y, insetRect.width, insetRect.height); renderer.setViewport(x, y, insetRect.width, insetRect.height);
      renderer.setClearColor(0x000000, 1); renderer.render(scene, icam); renderer.setClearColor(0x03060a, 1); renderer.setScissorTest(false);
    }
    if (now - uiT > 240) { uiT = now; updatePanels(); if (placeSel) placeInfo(); }
  }

  // ------------------------------------------------------------------ boot
  BN.forEach((n, i) => { const o = document.createElement('option'); o.value = n.toLowerCase(); o.textContent = n; $('goto').appendChild(o); });
  $('kvCat').innerHTML = kv([['Sun, planets, Pluto, Moon', '11, full gravity'], ['Moons of other planets', fmt(MOONS.length)], ['Asteroids and Trojans', fmt(SB.start[2])], ['Centaurs and Kuiper belt', fmt(SB.start[3] - SB.start[2])], ['Comets', fmt(SB.n - SB.start[3])], ['Objects in Earth orbit', fmt(SAT.n)], ['Deep-space probes', '5']]);
  $('kvPack').innerHTML = kv([['Earth, Moon, planet imagery', '12.6 MB'], ['Map and place data', '2.5 MB'], ['Orbit catalogues and code', '2.6 MB'], ['Used', '18 of 64 MB'], ['Sharpest imagery', '3.7 km per pixel']]);
  syncChecks();
  resize(); if (W <= 820) { $('panel').classList.add('shut'); $('collapse').textContent = '▸'; }
  runLesson('lock'); refreshWarp(); resize();
  say('Live from <b>' + utc(sim.t) + '</b>. Drag to orbit, scroll to zoom out as far as the heliopause, click a label to centre on it. Ask a question below, or type <b>help</b>.');
  window.__orrery = { C, get sim() { return sim; }, get mission() { return mission; }, setWarp, view, ask, doPlan, fly, runLesson, showTab };
  requestAnimationFrame(frame);
})();
