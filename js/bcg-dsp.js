/* bcg-dsp.js — the ECG + BCG analysis from pc/analyze.py, ported to run in the browser.
 *
 * Same sample rate, same bands, same detectors, same acceptance windows:
 *   FS 250 Hz · ECG 0.5-40 Hz · BCG heartbeat 1-10 Hz · breathing 0.1-0.7 Hz
 *   R->J window 0.10-0.45 s · minimum beat gap 0.40 s (150 bpm ceiling)
 *
 * The second-order sections are the exact scipy.signal.butter(2, ..., 'band')
 * coefficients for 250 Hz, and filtering is forward-backward (sosfiltfilt), so
 * this is the repository's offline pipeline rather than the firmware's
 * real-time biquads.
 */
(function (g) {
  'use strict';

  const FS = 250;
  const SOS = {
    ecg: [[0.14244424540752, 0.28488849081503, 0.14244424540752, 1, -0.68560005353206, 0.2606960322735],
          [1, -2, 1, 1, -1.9822347503854, 0.98239484627826]],
    hb:  [[0.010993221439015, 0.02198644287803, 0.010993221439015, 1, -1.7046399048693, 0.75126731643015],
          [1, -2, 1, 1, -1.9659599663, 0.96669461673411]],
    br:  [[5.6248097907579e-05, 0.00011249619581516, 5.6248097907579e-05, 1, -1.9817955453512, 0.98204321401374],
          [1, -2, 1, 1, -1.996791450434, 0.99679926071886]]
  };

  // ---- one biquad section, direct form II transposed -----------------------------------------
  function sosOnce(x, s) {
    const [b0, b1, b2, , a1, a2] = s, n = x.length, y = new Float64Array(n);
    let z1 = 0, z2 = 0;
    for (let i = 0; i < n; i++) {
      const v = x[i], o = b0 * v + z1;
      z1 = b1 * v - a1 * o + z2;
      z2 = b2 * v - a2 * o;
      y[i] = o;
    }
    return y;
  }
  const reverse = (x) => { const n = x.length, y = new Float64Array(n); for (let i = 0; i < n; i++) y[i] = x[n - 1 - i]; return y; };

  // forward then backward through every section: zero phase, like sosfiltfilt
  function sosfiltfilt(x, sos) {
    let y = Float64Array.from(x);
    for (const s of sos) y = sosOnce(y, s);
    y = reverse(y);
    for (const s of sos) y = sosOnce(y, s);
    return reverse(y);
  }

  // ---- helpers -------------------------------------------------------------------------------
  function percentile(arr, p) {
    const a = Float64Array.from(arr).sort();
    const i = (a.length - 1) * p / 100, lo = Math.floor(i), hi = Math.ceil(i);
    return lo === hi ? a[lo] : a[lo] + (a[hi] - a[lo]) * (i - lo);
  }
  const absOf = (x) => { const y = new Float64Array(x.length); for (let i = 0; i < x.length; i++) y[i] = Math.abs(x[i]); return y; };
  function median(a) { if (!a.length) return NaN; const s = Float64Array.from(a).sort(); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; }

  // local maxima, then drop the smaller of any pair closer than `distance`, as find_peaks does
  function localMaxima(x) {
    const out = [];
    for (let i = 1; i < x.length - 1; i++) {
      if (x[i] > x[i - 1] && x[i] >= x[i + 1]) {
        let j = i; while (j + 1 < x.length && x[j + 1] === x[i]) j++;      // plateau: take its middle
        if (j + 1 >= x.length || x[j + 1] < x[i]) out.push((i + j) >> 1);
        i = j;
      }
    }
    return out;
  }
  function enforceDistance(peaks, x, distance) {
    const order = peaks.slice().sort((a, b) => x[b] - x[a]);               // tallest first
    const keep = new Uint8Array(x.length);
    const taken = [];
    for (const p of order) {
      let ok = true;
      for (const t of taken) if (Math.abs(t - p) < distance) { ok = false; break; }
      if (ok) { taken.push(p); keep[p] = 1; }
    }
    return peaks.filter((p) => keep[p]);
  }
  // topographic prominence, the same measure scipy uses
  function prominence(x, p) {
    const h = x[p];
    let l = p, lmin = h;
    while (l > 0 && x[l] <= h) { l--; if (x[l] < lmin) lmin = x[l]; }
    let r = p, rmin = h;
    while (r < x.length - 1 && x[r] <= h) { r++; if (x[r] < rmin) rmin = x[r]; }
    return h - Math.max(lmin, rmin);
  }

  // ---- detectors, as in analyze.py -------------------------------------------------------------
  function detectR(ecgF) {
    const n = ecgF.length, w = Math.round(0.12 * FS);
    const d = new Float64Array(n);
    d[0] = 0; for (let i = 1; i < n; i++) d[i] = ecgF[i] - ecgF[i - 1];
    const sq = new Float64Array(n); for (let i = 0; i < n; i++) sq[i] = d[i] * d[i];
    // moving average of the squared derivative, centred
    const energy = new Float64Array(n), half = w >> 1;
    let acc = 0;
    for (let i = 0; i < n; i++) {
      acc += sq[i];
      if (i >= w) acc -= sq[i - w];
      const c = i - half; if (c >= 0) energy[c] = acc / w;
    }
    const thr = 0.3 * percentile(energy, 99);
    let pk = localMaxima(energy).filter((i) => energy[i] >= thr);
    pk = enforceDistance(pk, energy, Math.round(0.40 * FS));
    const sign = percentile(ecgF, 99.5) >= -percentile(ecgF, 0.5) ? 1 : -1;
    const w2 = Math.round(0.06 * FS), out = [];
    for (const i of pk) {
      if (i < w2 || i >= n - w2) continue;
      let best = i - w2;
      for (let k = i - w2; k < i + w2; k++) if (sign * ecgF[k] > sign * ecgF[best]) best = k;
      out.push(best);
    }
    return { peaks: [...new Set(out)].sort((a, b) => a - b), sign, energy, threshold: thr };
  }

  function detectPeaks(x, minGapS, promFactor, pctl) {
    const prom = promFactor * percentile(absOf(x), pctl);
    let pk = localMaxima(x).filter((i) => prominence(x, i) >= prom);
    return { peaks: enforceDistance(pk, x, Math.round(minGapS * FS)), prom };
  }

  // ---- the whole run -----------------------------------------------------------------------------
  function analyse(bcgRaw, ecgRaw) {
    const n = bcgRaw.length, toV = 3.3 / 65535;
    const bcg = new Float64Array(n), ecg = new Float64Array(n);
    for (let i = 0; i < n; i++) { bcg[i] = bcgRaw[i] * toV; ecg[i] = ecgRaw[i] * toV; }

    const ecgF = sosfiltfilt(ecg, SOS.ecg);
    const hb = sosfiltfilt(bcg, SOS.hb);
    const br = sosfiltfilt(bcg, SOS.br);

    const R = detectR(ecgF);
    const J = detectPeaks(hb, 0.40, 0.35, 95);
    const B = detectPeaks(br, 1.40, 0.30, 95);

    // match each R to the first J inside 0.10-0.45 s after it
    const lo = 0.10 * FS, hi = 0.45 * FS, delays = [], pairs = [];
    for (const r of R.peaks) {
      const c = J.peaks.find((j) => j >= r + lo && j <= r + hi);
      if (c !== undefined) { delays.push((c - r) / FS * 1000); pairs.push([r, c]); }
    }
    const rr = [];
    for (let i = 1; i < R.peaks.length; i++) rr.push((R.peaks[i] - R.peaks[i - 1]) / FS);

    // heart rate per 10 s window, stepped 5 s, from both signals
    const win = [];
    for (let s = 0; s + 10 * FS <= n; s += 5 * FS) {
      const rs = R.peaks.filter((p) => p >= s && p < s + 10 * FS);
      const js = J.peaks.filter((p) => p >= s && p < s + 10 * FS);
      if (rs.length > 2 && js.length > 2) {
        const de = [], dj = [];
        for (let i = 1; i < rs.length; i++) de.push((rs[i] - rs[i - 1]) / FS);
        for (let i = 1; i < js.length; i++) dj.push((js[i] - js[i - 1]) / FS);
        const hrE = 60 / median(de), hrB = 60 / median(dj);
        win.push({ t: s / FS, hrE, hrB, err: hrB - hrE });
      }
    }
    const errs = win.map((w) => Math.abs(w.err));

    return {
      fs: FS, n, bcg, ecg, ecgF, hb, br,
      r: R.peaks, j: J.peaks, breaths: B.peaks, sign: R.sign,
      energy: R.energy, rThreshold: R.threshold, jProm: J.prom,
      pairs, delays,
      hrEcg: rr.length ? 60 / median(rr) : NaN,
      hrBcg: J.peaks.length ? 60 * J.peaks.length / (n / FS) : NaN,
      rjMedian: median(delays),
      sensitivity: R.peaks.length ? delays.length / R.peaks.length : 0,
      ppv: J.peaks.length ? delays.length / J.peaks.length : 0,
      breathRate: 60 * B.peaks.length / (n / FS),
      windows: win,
      mae: errs.length ? errs.reduce((a, b) => a + b, 0) / errs.length : NaN,
      within5: errs.length ? errs.filter((e) => e <= 5).length / errs.length : NaN
    };
  }

  g.BCGDSP = { FS, SOS, analyse, sosfiltfilt, percentile, median };
})(window);
