/* Physics core: units km, s. Frame: ecliptic J2000, origin = Sun-Earth-Moon barycenter.
   Bodies: 0 Sun, 1 Earth, 2 Moon, 3 Ship (massless). Time t = seconds TDB since J2000.0 */
const Core = (function () {
  // 0 Sun, 1 Earth, 2 Moon, 3 Mercury, 4 Venus, 5 Mars, 6 Jupiter, 7 Saturn, 8 Uranus, 9 Neptune, 10 Pluto (planet systems with moons: barycentre, system mass)
  const GM = [1.32712440040944e11, 398600.436233, 4902.800076, 22032.09, 324858.592, 42828.375214, 126712764.8, 37940585.2, 5794548.6, 6836535.0, 977.0];   // DE421 values
  const RADIUS = [695700, 6371.0084, 1737.4, 2439.7, 6051.8, 3389.5, 69911, 58232, 25362, 24622, 1188.3];
  const NB = 11, SHIP = NB, S3 = 3 * NB;
  const G = 6.6743e-20, AU = 149597870.7, CLIGHT = 299792.458, DAY = 86400;
  const EPS = 84381.448 / 3600 * Math.PI / 180;                   // J2000 obliquity
  const CE = Math.cos(EPS), SE = Math.sin(EPS);
  const D2R = Math.PI / 180, TAU = 2 * Math.PI;
  const EARTH_POLE = [0, SE, CE];
  const ATM = 1.02;                                               // Earth shadow enlargement by atmosphere

  // ---------- small vector helpers ----------
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const unit = a => mul(a, 1 / len(a));
  const wrap = x => ((x % TAU) + TAU) % TAU;
  const wrapPi = x => { x = wrap(x); return x > Math.PI ? x - TAU : x; };

  // ---------- state ----------
  function makeState() { return { t: 0, p: new Float64Array(S3 + 3), v: new Float64Array(S3 + 3), ship: false }; }
  function clone(s) { return { t: s.t, p: Float64Array.from(s.p), v: Float64Array.from(s.v), ship: s.ship }; }
  const pos = (s, i) => [s.p[3 * i], s.p[3 * i + 1], s.p[3 * i + 2]];
  const vel = (s, i) => [s.v[3 * i], s.v[3 * i + 1], s.v[3 * i + 2]];
  const rel = (s, i, j) => [s.p[3 * i] - s.p[3 * j], s.p[3 * i + 1] - s.p[3 * j + 1], s.p[3 * i + 2] - s.p[3 * j + 2]];
  const relv = (s, i, j) => [s.v[3 * i] - s.v[3 * j], s.v[3 * i + 1] - s.v[3 * j + 1], s.v[3 * i + 2] - s.v[3 * j + 2]];
  function setBody(s, i, p, v) { for (let k = 0; k < 3; k++) { s.p[3 * i + k] = p[k]; s.v[3 * i + k] = v[k]; } }

  // ---------- gravity + integrator (4th-order symplectic, Forest-Ruth/Yoshida) ----------
  const acc = new Float64Array(S3 + 3);
  function accel(s) {
    const p = s.p; acc.fill(0);
    for (let i = 0; i < NB; i++) for (let j = i + 1; j < NB; j++) {
      const dx = p[3 * j] - p[3 * i], dy = p[3 * j + 1] - p[3 * i + 1], dz = p[3 * j + 2] - p[3 * i + 2];
      const r2 = dx * dx + dy * dy + dz * dz, ir3 = 1 / (r2 * Math.sqrt(r2));
      const fi = GM[j] * ir3, fj = GM[i] * ir3;
      acc[3 * i] += fi * dx; acc[3 * i + 1] += fi * dy; acc[3 * i + 2] += fi * dz;
      acc[3 * j] -= fj * dx; acc[3 * j + 1] -= fj * dy; acc[3 * j + 2] -= fj * dz;
    }
    if (s.ship) for (let j = 0; j < NB; j++) {
      const dx = p[3 * j] - p[S3], dy = p[3 * j + 1] - p[S3 + 1], dz = p[3 * j + 2] - p[S3 + 2];
      const r2 = dx * dx + dy * dy + dz * dz, f = GM[j] / (r2 * Math.sqrt(r2));
      acc[S3] += f * dx; acc[S3 + 1] += f * dy; acc[S3 + 2] += f * dz;
    }
  }
  const W1 = 1 / (2 - Math.cbrt(2)), W0 = -Math.cbrt(2) * W1;
  const YC = [W1 / 2, (W0 + W1) / 2, (W0 + W1) / 2, W1 / 2], YD = [W1, W0, W1];
  function step(s, dt) {
    const n = s.ship ? S3 + 3 : S3, p = s.p, v = s.v;
    for (let k = 0; k < 4; k++) {
      const c = YC[k] * dt; for (let i = 0; i < n; i++) p[i] += c * v[i];
      if (k < 3) { accel(s); const d = YD[k] * dt; for (let i = 0; i < n; i++) v[i] += d * acc[i]; }
    }
    s.t += dt;
  }
  // dynamical time of the ship: smallest sqrt(r^3/GM) over the bodies
  function shipTdyn(s) {
    let m = Infinity;
    for (let j = 1; j < 3; j++) {
      const dx = s.p[3 * j] - s.p[S3], dy = s.p[3 * j + 1] - s.p[S3 + 1], dz = s.p[3 * j + 2] - s.p[S3 + 2];
      const r2 = dx * dx + dy * dy + dz * dz, td = Math.sqrt(r2 * Math.sqrt(r2) / GM[j]);
      if (td < m) m = td;
    }
    return m;
  }
  const ETA = 0.012, DT_BODY = 120;
  /* advance to tTarget (either direction). Returns number of steps; stops early at maxSteps or if onStep returns true */
  function advance(s, tTarget, o) {
    o = o || {};
    const dtMax = o.dtMax || DT_BODY, maxSteps = o.maxSteps || Infinity, dir = tTarget >= s.t ? 1 : -1;
    let n = 0;
    while ((tTarget - s.t) * dir > 1e-9 && n < maxSteps) {
      let dt = dtMax;
      if (s.ship) dt = Math.min(dt, Math.max(0.5, ETA * shipTdyn(s)));
      const rem = Math.abs(tTarget - s.t);
      if (dt > rem) dt = rem;
      step(s, dir * dt); n++;
      if (o.onStep && o.onStep(s)) break;
    }
    return n;
  }

  // ---------- time ----------
  const jdFromT = t => 2451545.0 + t / DAY;
  const tFromJD = jd => (jd - 2451545.0) * DAY;
  const DT_TABLE = [[1900, -2.8], [1920, 21.2], [1940, 24.3], [1950, 29.1], [1960, 33.2], [1970, 40.2], [1980, 50.5], [1990, 56.9], [2000, 63.8], [2010, 66.1], [2020, 69.4], [2026, 69.2], [2100, 69.2]];
  function deltaT(t) {                       // TDB - UT, seconds
    const y = 2000 + t / (365.25 * DAY);
    if (y <= 1900) return DT_TABLE[0][1]; if (y >= 2100) return 69.2;
    for (let i = 1; i < DT_TABLE.length; i++) if (y <= DT_TABLE[i][0]) {
      const a = DT_TABLE[i - 1], b = DT_TABLE[i]; return a[1] + (b[1] - a[1]) * (y - a[0]) / (b[0] - a[0]);
    }
  }
  const msFromT = t => (jdFromT(t) - 2440587.5) * 86400000 - deltaT(t) * 1000;   // UTC ms
  function tFromMs(ms) { let t = tFromJD(ms / 86400000 + 2440587.5); return t + deltaT(t); }

  // ---------- ephemeris checkpoints (DE421, 1 Jan each year) ----------
  let CP = null;
  function setCheckpoints(cp) { CP = cp; }
  function loadCheckpoint(row) {
    const s = makeState(); s.t = tFromJD(row[0]);
    let M = 0; const cp = [0, 0, 0], cv = [0, 0, 0];
    for (let i = 0; i < NB; i++) {
      M += GM[i];
      for (let k = 0; k < 3; k++) { s.p[3 * i + k] = row[1 + 6 * i + k]; s.v[3 * i + k] = row[4 + 6 * i + k]; cp[k] += GM[i] * s.p[3 * i + k]; cv[k] += GM[i] * s.v[3 * i + k]; }
    }
    for (let i = 0; i < NB; i++) for (let k = 0; k < 3; k++) { s.p[3 * i + k] -= cp[k] / M; s.v[3 * i + k] -= cv[k] / M; }
    return s;
  }
  function stateAt(t) {                      // nearest checkpoint, then integrate
    const jd = jdFromT(t); let best = CP[0];
    for (const r of CP) if (Math.abs(r[0] - jd) < Math.abs(best[0] - jd)) best = r;
    const s = loadCheckpoint(best); advance(s, t); return s;
  }
  const inRange = t => { const jd = jdFromT(t); return jd >= CP[0][0] - 183 && jd <= CP[CP.length - 1][0] + 183; };

  // ---------- orientation ----------
  function earthAngle(t) {
    const d = jdFromT(t) - deltaT(t) / DAY - 2451545.0;
    return TAU * (((0.7790572732640 + 1.00273781191135448 * d) % 1 + 1) % 1);
  }
  const eq2ecl = v => [v[0], CE * v[1] + SE * v[2], -SE * v[1] + CE * v[2]];
  // columns: body-fixed x (lon 0), y (lon 90E), z (north pole), in ecliptic coordinates
  function earthFrame(t) {
    const a = earthAngle(t), c = Math.cos(a), s = Math.sin(a);
    return [eq2ecl([c, s, 0]), eq2ecl([-s, c, 0]), EARTH_POLE];
  }
  function fromFrame(f, lat, lon) {
    const cl = Math.cos(lat), x = cl * Math.cos(lon), y = cl * Math.sin(lon), z = Math.sin(lat);
    return [f[0][0] * x + f[1][0] * y + f[2][0] * z, f[0][1] * x + f[1][1] * y + f[2][1] * z, f[0][2] * x + f[1][2] * y + f[2][2] * z];
  }
  const toFrame = (f, v) => [dot(v, f[0]), dot(v, f[1]), dot(v, f[2])];
  const sitePos = (t, latDeg, lonDeg) => fromFrame(earthFrame(t), latDeg * D2R, lonDeg * D2R);

  // Moon: Cassini's laws. Mean elements (Meeus), reduced to the J2000 equinox.
  const MOON_I = 1.54242 * D2R;
  function moonMean(t) {
    const T = t / (36525 * DAY), prec = 1.396971 * T;
    return { L: (218.3164477 + 481267.88123421 * T - 0.0015786 * T * T - prec) * D2R, Om: (125.0445479 - 1934.1362891 * T + 0.0020754 * T * T - prec) * D2R };
  }
  const MOON_SPIN_RATE = 481267.88123421 * D2R / (36525 * DAY);   // rad/s, sidereal mean motion
  /* spin: null (locked, real) or {t0, W0, rate} giving inertial rotation angle W = W0 + rate*(t - t0) */
  function moonFrame(t, spin) {
    const m = moonMean(t), W = spin ? spin.W0 + spin.rate * (t - spin.t0) : m.L + Math.PI;
    const F = W - m.Om - Math.PI, sI = Math.sin(MOON_I), cI = Math.cos(MOON_I);
    const pole = [-sI * Math.sin(m.Om), sI * Math.cos(m.Om), cI];
    const a = [-Math.cos(m.Om), -Math.sin(m.Om), 0], b = cross(pole, a);
    const x = add(mul(a, Math.cos(F)), mul(b, Math.sin(F)));
    return [x, cross(pole, x), pole];
  }
  const moonW = t => moonMean(t).L + Math.PI;
  function libration(s, spin) {              // sub-Earth point on the Moon, degrees
    const d = toFrame(moonFrame(s.t, spin), unit(rel(s, 1, 2)));
    return { lon: Math.atan2(d[1], d[0]) / D2R, lat: Math.asin(d[2]) / D2R };
  }

  // ---------- orbits ----------
  function elements(r, v, mu) {
    const R = len(r), V2 = dot(v, v), h = cross(r, v), H = len(h);
    const ev = sub(mul(cross(v, h), 1 / mu), mul(r, 1 / R)), e = len(ev);
    const energy = V2 / 2 - mu / R, a = -mu / (2 * energy);
    const hu = mul(h, 1 / H), P = e > 1e-9 ? mul(ev, 1 / e) : unit(r), Q = cross(hu, P);
    const nu = Math.atan2(dot(r, Q), dot(r, P));
    return { a, e, inc: Math.acos(hu[2]), h, hu, P, Q, nu, energy, r: R, v: Math.sqrt(V2), rp: a * (1 - e), ra: e < 1 ? a * (1 + e) : Infinity, period: a > 0 ? TAU * Math.sqrt(a * a * a / mu) : Infinity, p: H * H / mu };
  }
  function orbitPoints(el, n) {
    const out = [], lim = el.e < 1 ? Math.PI : Math.acos(-1 / el.e) * 0.97;
    for (let k = 0; k <= n; k++) {
      const nu = -lim + 2 * lim * k / n, r = el.p / (1 + el.e * Math.cos(nu));
      out.push(add(mul(el.P, r * Math.cos(nu)), mul(el.Q, r * Math.sin(nu))));
    }
    return out;
  }
  function energy(s) {                       // total mechanical energy / G  (bodies only)
    let E = 0;
    for (let i = 0; i < NB; i++) { const v = vel(s, i); E += 0.5 * GM[i] * dot(v, v); for (let j = i + 1; j < NB; j++) E -= GM[i] * GM[j] / len(rel(s, i, j)); }
    return E;
  }

  // ---------- light and shadow ----------
  // shadow of body `occ` evaluated at point of body `tgt` centre
  function shadowGeom(s, occ, tgt) {
    const SO = rel(s, occ, 0), D = len(SO), u = mul(SO, 1 / D), d = rel(s, tgt, occ), z = dot(d, u);
    const rho = len(sub(d, mul(u, z))), Ro = RADIUS[occ], k = occ === 1 ? ATM : 1;
    return { z, rho, D, ru: k * (Ro - z * (RADIUS[0] - Ro) / D), rp: k * (Ro + z * (RADIUS[0] + Ro) / D), umbraLen: Ro * D / (RADIUS[0] - Ro) };
  }
  function phase(s) {
    const ms = unit(rel(s, 0, 2)), me = unit(rel(s, 1, 2)), k = (1 + dot(ms, me)) / 2;
    const em = rel(s, 2, 1), es = rel(s, 0, 1);
    const elong = wrap(Math.atan2(em[1], em[0]) - Math.atan2(es[1], es[0]));
    const names = ['New Moon', 'Waxing crescent', 'First quarter', 'Waxing gibbous', 'Full Moon', 'Waning gibbous', 'Last quarter', 'Waning crescent'];
    const deg = elong / D2R; let idx;
    if (deg < 6 || deg > 354) idx = 0; else if (deg < 84) idx = 1; else if (deg < 96) idx = 2; else if (deg < 174) idx = 3;
    else if (deg < 186) idx = 4; else if (deg < 264) idx = 5; else if (deg < 276) idx = 6; else idx = 7;
    const es2 = unit(rel(s, 0, 1)), em2 = unit(rel(s, 2, 1));
    return { lit: k, elong, name: names[idx], earthLit: (1 - dot(es2, em2)) / 2 };
  }
  function classifyLunar(g) {
    const Rm = RADIUS[2]; if (g.z <= 0 || g.rho > g.rp + Rm) return null;
    const mag = (g.ru + Rm - g.rho) / (2 * Rm);
    return { kind: 'lunar', type: g.rho < g.ru - Rm ? 'Total' : g.rho < g.ru + Rm ? 'Partial' : 'Penumbral', mag };
  }
  function classifySolar(g) {
    const Re = RADIUS[1]; if (g.z <= 0 || g.rho > g.rp + Re) return null;
    if (g.rho >= Re) return { kind: 'solar', type: 'Partial', mag: (g.rp + Re - g.rho) / (g.rp - g.ru) };
    const zs = g.z - Math.sqrt(Re * Re - g.rho * g.rho), ruS = RADIUS[2] - zs * (RADIUS[0] - RADIUS[2]) / g.D;
    return { kind: 'solar', type: ruS > 0 ? 'Total' : 'Annular', mag: 1, umbraWidth: 2 * Math.abs(ruS) };
  }
  /* scan forward for the next eclipse of the given kind ('lunar'|'solar'|'any') */
  function findEclipse(s0, kind, maxDays) {
    const s = clone(s0); s.ship = false;
    const tEnd = s.t + (maxDays || 500) * DAY, DT = 300;
    const defs = []; if (kind !== 'solar') defs.push({ occ: 1, tgt: 2, f: classifyLunar }); if (kind !== 'lunar') defs.push({ occ: 2, tgt: 1, f: classifySolar });
    const prev = defs.map(() => [Infinity, Infinity]); let snaps = [clone(s), clone(s)];
    while (s.t < tEnd) {
      step(s, DT);
      for (let k = 0; k < defs.length; k++) {
        const d = defs[k], g = shadowGeom(s, d.occ, d.tgt), rho = g.z > 0 ? g.rho : Infinity, pr = prev[k];
        if (pr[1] < pr[0] && pr[1] <= rho && d.f(shadowGeom(snaps[1], d.occ, d.tgt))) {
          const r = clone(snaps[0]); let last = Infinity, best = null;       // refine at 10 s
          for (let i = 0; i < 80; i++) { step(r, 10); const gg = shadowGeom(r, d.occ, d.tgt); if (gg.rho > last) break; last = gg.rho; best = { g: gg, t: r.t }; }
          const c = best && d.f(best.g);
          if (c && best.t > s0.t + 60) return Object.assign(c, { t: best.t, rho: best.g.rho, ru: best.g.ru, rp: best.g.rp });
        }
        pr[0] = pr[1]; pr[1] = rho;
      }
      snaps = [snaps[1], clone(s)];
    }
    return null;
  }
  function findPhase(s0, targetElong) {      // next time elongation crosses target (0 new, PI full)
    const s = clone(s0); s.ship = false; let prev = wrapPi(phase(s).elong - targetElong);
    for (let i = 0; i < 9000; i++) {
      step(s, 300); const cur = wrapPi(phase(s).elong - targetElong);
      if (prev < 0 && cur >= 0 && cur - prev < 1) return s.t - 300 * cur / (cur - prev);
      prev = cur;
    }
    return null;
  }

  // ---------- mission planning: launch site -> parking orbit -> translunar injection -> Moon ----------
  function parkingState(s, site, alt, inc) {   // s = body state at liftoff
    const f = earthFrame(s.t), rh = fromFrame(f, site.lat * D2R, site.lon * D2R);
    const east = unit(cross(EARTH_POLE, rh)), north = cross(rh, east);
    const sinAz = Math.min(1, Math.cos(inc) / Math.cos(site.lat * D2R)), az = Math.asin(sinAz);
    const vh = add(mul(north, Math.cos(az)), mul(east, sinAz)), r = RADIUS[1] + alt, vc = Math.sqrt(GM[1] / r);
    return { r: mul(rh, r), v: mul(vh, vc), n: cross(rh, vh), rh, vh, az, vc, radius: r };
  }
  function placeShip(s, pk) { s.ship = true; setBody(s, SHIP, add(pos(s, 1), pk.r), add(vel(s, 1), pk.v)); }
  function burnPrograde(s, ref, dv) { const u = unit(relv(s, SHIP, ref)); for (let k = 0; k < 3; k++) s.v[S3 + k] += u[k] * dv; }
  function circularize(s, ref) {               // returns delta-v magnitude
    const r = rel(s, SHIP, ref), v = relv(s, SHIP, ref), R = len(r), ru = mul(r, 1 / R);
    const vt = sub(v, mul(ru, dot(v, ru))), nv = mul(unit(vt), Math.sqrt(GM[ref] / R)), d = sub(nv, v);
    for (let k = 0; k < 3; k++) s.v[S3 + k] += d[k];
    return len(d);
  }
  /* fly one candidate. Returns perilune geometry; if rec is given, pushes trajectory samples */
  function flyCandidate(base, site, o, t0, tau, rec) {
    const s = clone(base); s.ship = false; advance(s, t0);
    const pk = parkingState(s, site, o.alt, o.inc); placeShip(s, pk);
    const sample = ph => rec && rec.push({ t: s.t, g: rel(s, SHIP, 1), m: rel(s, 2, 1), ph });
    let cnt = 0; const thin = (ph, every) => { if (cnt++ % every === 0) sample(ph); };
    sample(0); advance(s, t0 + tau, { onStep: () => { thin(0, 4); } });
    burnPrograde(s, 1, o.dv); sample(1);
    const hist = []; let res = null, v0 = null; const tEnd = s.t + 9 * DAY;
    advance(s, tEnd, {
      dtMax: 600, onStep: () => {
        const r = rel(s, SHIP, 2), d = len(r); thin(1, d < 60000 ? 2 : 3);
        if (!v0 && d < 66000) v0 = relv(s, SHIP, 2);
        hist.push([s.t, d, r, relv(s, SHIP, 2)]); if (hist.length > 3) hist.shift();
        if (hist.length === 3 && hist[1][1] < 120000 && hist[0][1] > hist[1][1] && hist[1][1] <= hist[2][1]) {
          const [a, b, c] = hist, h1 = b[0] - a[0], h2 = c[0] - b[0];
          // parabola through d^2 at three times
          const y0 = a[1] * a[1], y1 = b[1] * b[1], y2 = c[1] * c[1];
          const A = ((y2 - y1) / h2 - (y1 - y0) / h1) / (h1 + h2), B = (y1 - y0) / h1 + A * h1;
          const tm = -B / (2 * A), dmin = Math.sqrt(Math.max(0, y1 + B * tm + A * tm * tm));
          res = { tPeri: b[0] + tm, dmin, r: b[2], v: b[3], v0 }; return true;
        }
        return len(rel(s, SHIP, 1)) < RADIUS[1];
      }
    });
    if (!res) return { pk, miss: true, s };
    // Flyby angular momentum about the Moon is smooth in the aim point (unlike perilune radius), so target that.
    const hM = unit(cross(rel(s, 2, 1), relv(s, 2, 1))), h = cross(res.r, res.v), S = unit(res.v0 || res.v), e2 = unit(cross(hM, S));
    const mu = GM[2], vinf2 = dot(res.v, res.v) - 2 * mu / len(res.r), rpT = RADIUS[2] + o.peri + (o.periAdj || 0), vpT = Math.sqrt(Math.max(0.01, vinf2 + 2 * mu / rpT));
    return { pk, s, tPeri: res.tPeri, dmin: res.dmin, c1: dot(h, e2) / vpT, c2: dot(h, hM) / vpT + rpT, vPeri: len(res.v) };
  }
  function planTransfer(base, site, opt) {
    const o = Object.assign({ alt: 185, extra: 0.012, peri: 110, capture: true, searchFrom: 600 }, opt);
    // coarse Earth-relative Moon ephemeris for the first guess
    const eph = [], es = clone(base); es.ship = false; const H = 600, N = Math.ceil(9.5 * DAY / H);
    for (let i = 0; i <= N; i++) { eph.push(rel(es, 2, 1)); step(es, H / 2); step(es, H / 2); }
    const moonAt = t => { const x = Math.min(N - 1e-6, Math.max(0, (t - base.t) / H)), i = Math.floor(x), f = x - i; return add(mul(eph[i], 1 - f), mul(eph[i + 1], f)); };
    const r0 = RADIUS[1] + o.alt, vc = Math.sqrt(GM[1] / r0), nPark = vc / r0, mu = GM[1];
    const kepler = rM => {                     // transfer ellipse reaching distance rM
      const aH = (r0 + rM) / 2, dvMin = Math.sqrt(mu * (2 / r0 - 1 / aH)) - vc, dv = dvMin + o.extra, v0 = vc + dv;
      const a = 1 / (2 / r0 - v0 * v0 / mu), e = 1 - r0 / a, cn = Math.max(-1, Math.min(1, (a * (1 - e * e) / rM - 1) / e)), nu = Math.acos(cn);
      const E = 2 * Math.atan(Math.sqrt((1 - e) / (1 + e)) * Math.tan(nu / 2)), tof = (E - e * Math.sin(E)) * Math.sqrt(a * a * a / mu);
      return { dv, nu, tof };
    };
    let kp = kepler(len(moonAt(base.t + 3.5 * DAY)));
    const sFrame = t => { const f = earthFrame(t); return fromFrame(f, site.lat * D2R, site.lon * D2R); };
    const planeOf = (t0, inc) => {
      const rh = sFrame(t0), east = unit(cross(EARTH_POLE, rh)), north = cross(rh, east);
      const sinAz = Math.min(1, Math.cos(inc) / Math.cos(site.lat * D2R)), vh = add(mul(north, Math.sqrt(1 - sinAz * sinAz)), mul(east, sinAz));
      return { rh, n: cross(rh, vh) };
    };
    const incFor = t0 => { const d = Math.asin(dot(unit(moonAt(t0 + 2700 + kp.tof)), EARTH_POLE)); return Math.min(Math.max(Math.abs(site.lat) * D2R, Math.abs(d) + 4 * D2R), 80 * D2R); };
    const g = t0 => dot(planeOf(t0, incFor(t0)).n, unit(moonAt(t0 + 2700 + kp.tof)));
    // launch windows: zero crossings of g over the next 26 h
    const wins = []; let tp = base.t + o.searchFrom, gp = g(tp);
    for (let t = tp + 300; t < base.t + o.searchFrom + 26 * 3600 && wins.length < 3; t += 300) {
      const gc = g(t);
      if (gp * gc <= 0) { let a = tp, b = t, ga = gp; for (let i = 0; i < 30; i++) { const m = (a + b) / 2, gm = g(m); if (ga * gm <= 0) b = m; else { a = m; ga = gm; } } wins.push((a + b) / 2); }
      tp = t; gp = gc;
    }
    if (!wins.length) return { ok: false, reason: 'No launch window found in the next 26 hours.' };
    let best = null;
    for (const w of wins) {
      let t0 = w, tau = 0; const inc = incFor(t0); o.inc = inc;
      for (let it = 0; it < 4; it++) {         // first guess from two-body geometry
        const pl = planeOf(t0, inc), tArr = t0 + tau + kp.tof, mArr = moonAt(tArr);
        kp = kepler(len(mArr));
        const mh = unit(sub(mArr, mul(pl.n, dot(mArr, pl.n)))), q = cross(pl.n, mh);
        const pd = add(mul(mh, Math.cos(-kp.nu)), mul(q, Math.sin(-kp.nu)));   // perigee direction
        tau = wrap(Math.atan2(dot(pd, cross(pl.n, pl.rh)), dot(pd, pl.rh))) / nPark;
      }
      o.dv = kp.dv;
      const F = (a, b) => { const c = flyCandidate(base, site, o, a, b); return c.miss ? null : [c.c1, c.c2, c]; };
      const norm = f => Math.hypot(f[0], f[1]);
      let f = F(t0, tau);
      if (!f) {                                 // rescue: scan the parking orbit for the closest pass
        let bd = Infinity, bt = tau;
        for (let k = 0; k < 60; k++) { const tt = k * TAU / nPark / 60, c = flyCandidate(base, site, o, t0, tt); if (!c.miss && c.dmin < bd) { bd = c.dmin; bt = tt; } }
        tau = bt; f = F(t0, tau); if (!f) continue;
      }
      let ok = false, polish = 0; o.periAdj = 0;
      for (let it = 0; it < 40; it++) {
        if (norm(f) < 0.05) {
          const miss = RADIUS[2] + o.peri - f[2].dmin;
          if (Math.abs(miss) < 0.5 || polish++ > 4) { ok = true; break; }
          o.periAdj += miss; f = F(t0, tau); if (!f) break; continue;
        }
        const hA = 2, hB = 0.2, fa = F(t0 + hA, tau), fb = F(t0, tau + hB); if (!fa || !fb) break;
        const j11 = (fa[0] - f[0]) / hA, j21 = (fa[1] - f[1]) / hA, j12 = (fb[0] - f[0]) / hB, j22 = (fb[1] - f[1]) / hB, det = j11 * j22 - j12 * j21;
        if (!isFinite(det) || Math.abs(det) < 1e-12) break;
        let dA = -(j22 * f[0] - j12 * f[1]) / det, dB = -(-j21 * f[0] + j11 * f[1]) / det;
        const sc = Math.min(1, 900 / Math.abs(dA || 1), 40 / Math.abs(dB || 1)); dA *= sc; dB *= sc;
        let lam = 1, nf = null;
        for (let k = 0; k < 7; k++) { nf = F(t0 + lam * dA, tau + lam * dB); if (nf && norm(nf) < norm(f)) break; lam /= 2; nf = null; }
        if (!nf) break;
        t0 += lam * dA; tau += lam * dB; f = nf;
        if (tau < 0) { tau += TAU / nPark; const f2 = F(t0, tau); if (f2) f = f2; else tau -= TAU / nPark; }
      }
      const cand = { t0, tau, inc, dv: o.dv, err: f ? norm(f) : 1e9, ok, adj: o.periAdj };
      if (!best || (cand.ok && !best.ok) || (cand.ok === best.ok && cand.err < best.err && !best.ok)) best = cand;
      if (best.ok) break;
    }
    if (!best) return { ok: false, reason: 'Could not reach the Moon from this site in the next day.' };
    // final flight, recorded
    o.inc = best.inc; o.dv = best.dv; o.periAdj = best.adj; const path = [];
    const c = flyCandidate(base, site, o, best.t0, best.tau, path);
    const s = c.s; let loi = 0;
    const rp = c.dmin, vCirc = Math.sqrt(GM[2] / rp); loi = c.vPeri - vCirc;
    if (o.capture) circularize(s, 2);
    let k = 0; const tStop = s.t + (o.capture ? 2 * TAU * Math.sqrt(rp * rp * rp / GM[2]) : 4 * DAY);
    advance(s, tStop, { dtMax: 600, onStep: () => { if (k++ % 2 === 0) path.push({ t: s.t, g: rel(s, SHIP, 1), m: rel(s, 2, 1), ph: 2 }); } });
    return {
      ok: best.ok, err: best.err, site, alt: o.alt, inc: best.inc, az: c.pk.az, capture: o.capture, periAlt: o.peri,
      tLaunch: best.t0, tTLI: best.t0 + best.tau, tPeri: c.tPeri, dvTLI: best.dv, dvLOI: loi, vPeri: c.vPeri, rPeri: rp, path
    };
  }

  return {
    GM, RADIUS, NB, SHIP, G, AU, CLIGHT, DAY, D2R, TAU, EARTH_POLE, MOON_I, MOON_SPIN_RATE, ATM, DT_BODY,
    sub, add, mul, dot, cross, len, unit, wrap, wrapPi,
    makeState, clone, pos, vel, rel, relv, setBody, step, advance, shipTdyn,
    jdFromT, tFromJD, deltaT, msFromT, tFromMs, setCheckpoints, loadCheckpoint, stateAt, inRange,
    earthAngle, earthFrame, fromFrame, toFrame, sitePos, moonMean, moonFrame, moonW, libration,
    elements, orbitPoints, energy, shadowGeom, phase, classifyLunar, classifySolar, findEclipse, findPhase,
    parkingState, placeShip, burnPrograde, circularize, planTransfer
  };
})();
if (typeof module !== 'undefined') module.exports = Core;
