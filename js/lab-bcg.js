/* lab-bcg.js — ECG + BCG monitor. Plays back 90 s of the real T16 recording and runs
 * the repository's own analysis over it in the browser. */
(function (g) {
  'use strict';
  const { html, makeStage, fitCanvas, tabs, slider } = g.Lab;
  const DATA = 'data/t16-90s.u16';
  const FS = 250;

  function mount(root) {
    root.innerHTML = '';
    const L = html(`
      <div class="lab-layout">
        <div class="stage-col">
          <div class="stage short" id="bg-stage"><div class="stage-hint">Pico 2 samples both channels on one ADC · drag to orbit</div></div>
          <div class="scope-wrap"><canvas id="bg-scope"></canvas></div>
        </div>
        <aside class="side">
          <div class="tabs"><button data-t="rec" class="on">Recording</button><button data-t="agree">Agreement</button><button data-t="pipe">Pipeline</button></div>
          <div class="pane on" data-p="rec">
            <div class="note" id="bg-note">Loading 90 seconds of <b>T16_ecg.csv</b> — a real simultaneous ECG and BCG recording from the repository, 250 Hz, 22 500 samples per channel…</div>
            ${slider('playback speed', 'bg-speed', 0.5, 8, 0.5, 2, '×')}
            <div class="btnrow"><button id="bg-play">pause</button><button id="bg-restart">restart</button></div>
            <label class="sw"><input type="checkbox" id="bg-marks" checked> <span>mark detected R-peaks and J-peaks</span></label>
            <label class="sw"><input type="checkbox" id="bg-breath"> <span>show the breathing band instead of the heartbeat band</span></label>
            <div class="kv" id="bg-live"></div>
          </div>
          <div class="pane" data-p="agree">
            <div class="note">Heart rate read from the BCG alone, against the ECG as reference, in 10-second windows stepped every 5 seconds — the comparison <code>pc/analyze.py</code> makes.</div>
            <div class="kv" id="bg-stats"></div>
            <table class="tbl" id="bg-wins"><thead><tr><th>t</th><th>ECG</th><th>BCG</th><th>error</th></tr></thead><tbody></tbody></table>
          </div>
          <div class="pane" data-p="pipe"><div class="pipe" id="bg-pipe"></div></div>
        </aside>
      </div>`);
    root.appendChild(L); tabs(L);
    const $ = (s) => L.querySelector(s);

    $('#bg-pipe').innerHTML = [
      ['Sensor', 'MiniSense 100', 'A piezo cantilever under the body. Every heartbeat ejects blood and the body recoils; the beam bends by a hair and puts out a few millivolts.'],
      ['1 · Input buffer', '≈332 MΩ', 'Bootstrapped unity-gain buffer around a TLV271. A piezo needs an enormous input impedance or the low-frequency content bleeds away.'],
      ['2 · Pre-filter', '0.072 – 15.4 Hz', 'Film capacitors, because an electrolytic leaks too much at 0.07 Hz. Sets the band before any real gain is applied.'],
      ['3 · Main amplifier', '×114', 'Non-inverting. Measured ×98 at 2 Hz. Overall chain gain comes out near ×210.'],
      ['4 · Output stage', '×2.1 · bias 1.35 V', 'Inverting, and shifts the signal to sit in the middle of the Pico ADC range.'],
      ['5 · Sampling', '250 Hz · 16× oversample', 'ECG on GP26/ADC0, BCG on GP27/ADC1, interleaved: 8 000 conversions a second, both channels in the same sample.'],
      ['6 · Bands', '1–10 Hz · 0.1–0.7 Hz', 'Heartbeat band for J-peaks, breathing band for respiration. Second-order Butterworth, run forward and backward so there is no phase shift.'],
      ['7 · Detection', 'R-peaks · J-peaks', 'R-peaks from the squared derivative over a 120 ms window. J-peaks by prominence, at least 0.40 s apart. A J-peak counts as matched if it lands 0.10–0.45 s after an R-peak.'],
    ].map((r) => `<div class="stagecard"><b>${r[0]}</b><i>${r[1]}</i><p>${r[2]}</p></div>`).join('');

    // ---- 3D: Pico 2, the ECG board and the piezo sensor ------------------------------------------
    const S = g.Studio, MT = S.MAT, PAL = g.PAL;
    const st = makeStage($('#bg-stage'), { cam: [-3, 23, 54], target: [-2, 1.0, -2.6], fov: 31, minDist: 26, maxDist: 96 });
    const put = (m, x, y, z, p) => { m.position.set(x, y, z); (p || st.scene).add(m); m.castShadow = true; m.receiveShadow = true; return m; };
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

    // bench surface
    const mat = new THREE.Mesh(new THREE.PlaneGeometry(78, 50), S.P(PAL.dark ? 0x191b1f : 0xd9d5c8, { roughness: 0.97, envMapIntensity: PAL.dark ? 0.15 : 0.4 }));
    mat.rotation.x = -Math.PI / 2; mat.position.y = 0.02; mat.receiveShadow = true; st.scene.add(mat);

    // Pico 2
    const pico = new THREE.Group(); pico.position.set(2.5, 0, 1); pico.rotation.y = -0.08; st.scene.add(pico);
    put(S.rbox(10.5, 0.6, 5.2, 0.5, 0.14, S.P(0x1f7a3f, { roughness: 0.55 }), 'xz'), 0, 0.3, 0, pico);
    put(new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.45, 4.2), MT.chip()), -0.4, 0.82, 0, pico);
    put(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.6, 1.9), MT.can()), -4.6, 0.9, 0, pico);     // USB
    for (let i = 0; i < 20; i++) [-2.3, 2.3].forEach((z) => put(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.4, 0.22), MT.gold()), -4.6 + i * 0.49, 0.55, z, pico));
    const led = put(new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.16, 12), S.P(0x30d060, { emissive: 0x30d060, emissiveIntensity: 0.3 })), 3.4, 0.68, 1.6, pico);

    // the 4-layer ECG board
    const ecgb = new THREE.Group(); ecgb.position.set(-11.5, 0, -2.5); ecgb.rotation.y = 0.16; st.scene.add(ecgb);
    put(S.rbox(12, 0.7, 9, 0.4, 0.12, S.P(0x14171b, { roughness: 0.5 }), 'xz'), 0, 0.35, 0, ecgb);
    put(new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.5, 2.4), MT.chip()), -1.6, 0.95, -1.2, ecgb);   // in-amp
    put(new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.5), MT.chip()), 2.2, 0.92, 1.4, ecgb);    // digipot
    put(new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.4, 1.2), MT.chip()), 3.6, 0.9, -1.8, ecgb);     // DAC
    for (let i = 0; i < 7; i++) put(new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.26, 0.3), MT.can()), -4.4 + i * 1.3, 0.83, 3.1, ecgb);
    [[-4.2, -3.1], [-2.6, -3.1], [-1.0, -3.1]].forEach(([x, z], i) =>
      put(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.5, 18), S.P([0xc9332a, 0x151515, 0x2f9a4e][i])), x, 0.9, z, ecgb));

    // MiniSense 100 piezo
    const piez = new THREE.Group(); piez.position.set(8, 0, -7.5); piez.rotation.y = -0.3; st.scene.add(piez);
    put(S.rbox(3.4, 0.5, 2.6, 0.3, 0.1, S.P(0x1f7a3f, { roughness: 0.6 }), 'xz'), 0, 0.25, 0, piez);
    const beam = put(new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.1, 1.2), S.P(0xb9bcc0, { metalness: 0.6, roughness: 0.35 })), 4.2, 0.6, 0, piez);
    put(new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.55, 1.1), MT.can()), 7.0, 0.85, 0, piez);       // tip mass

    // wires
    const wire = (a, b, color, sag = 2.2) => {
      const c = new THREE.CatmullRomCurve3([V3(...a), V3((a[0] + b[0]) / 2, sag, (a[2] + b[2]) / 2 - 1), V3(...b)]);
      st.scene.add(new THREE.Mesh(new THREE.TubeGeometry(c, 36, 0.11, 8), S.P(color, { roughness: 0.6 })));
    };
    wire([-6.3, 0.7, -0.6], [-1.5, 0.6, 0.3], 0xc9332a);          // ECG board -> ADC0
    wire([8.6, 0.6, -6.6], [4.6, 0.6, -1.3], 0x2f7ad0);           // piezo -> front end -> ADC1
    wire([-7.0, 0.7, 0.9], [-1.5, 0.6, 2.1], 0x151515);           // ground

    S.callouts($('#bg-stage'), st, [
      { text: 'Pico 2 · ADC0 + ADC1', pos: V3(2.1, 0.9, 2.6), side: 1, len: 22, dy: 44 },
      { text: 'ECG board · 4-layer', pos: V3(-11.5, 1.1, -2.5), side: 1, len: 16, dy: -46 },
      { text: 'MiniSense 100 piezo', pos: V3(8.0, 0.8, -8.6), side: -1, len: 14, dy: -40 },
      { text: 'instrumentation amp', pos: V3(-13.1, 1.3, -3.7), side: 1, len: 14, dy: 56 },
    ]);

    // ---- scope ---------------------------------------------------------------------------------
    const cv = $('#bg-scope'), cx = cv.getContext('2d');
    let A = null, cursor = 0, playing = true, raf = 0, last = performance.now();
    const SPAN = 6 * FS;                                   // 6 s on screen

    function drawEmpty(msg) {
      fitCanvas(cv); const w = cv.clientWidth, h = cv.clientHeight;
      cx.fillStyle = PAL.paper; cx.fillRect(0, 0, w, h);
      cx.fillStyle = PAL.mute; cx.font = '12px ui-monospace, monospace'; cx.textAlign = 'center';
      cx.fillText(msg, w / 2, h / 2); cx.textAlign = 'left';
    }
    drawEmpty('loading the recording…');

    function trace(y0, hgt, data, from, to, peaks, colour, label, unit) {
      const w = cv.clientWidth;
      let lo = Infinity, hi = -Infinity;
      for (let i = from; i < to; i++) { const v = data[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
      const pad = (hi - lo) * 0.15 || 0.01; lo -= pad; hi += pad;
      const X = (i) => (i - from) / (to - from) * w;
      const Y = (v) => y0 + hgt - (v - lo) / (hi - lo) * hgt;
      cx.strokeStyle = PAL.dark ? 'rgba(233,230,223,.10)' : 'rgba(22,24,28,.08)'; cx.lineWidth = 1;
      for (let k = 0; k <= 6; k++) { const x = w * k / 6; cx.beginPath(); cx.moveTo(x, y0); cx.lineTo(x, y0 + hgt); cx.stroke(); }
      cx.beginPath(); cx.moveTo(0, y0 + hgt / 2); cx.lineTo(w, y0 + hgt / 2); cx.stroke();
      cx.strokeStyle = colour; cx.lineWidth = 1.4; cx.beginPath();
      for (let i = from; i < to; i++) { const x = X(i), y = Y(data[i]); i === from ? cx.moveTo(x, y) : cx.lineTo(x, y); }
      cx.stroke();
      if ($('#bg-marks').checked && peaks) {
        cx.fillStyle = PAL.acc;
        for (const p of peaks) {
          if (p < from || p >= to) continue;
          const x = X(p), y = Y(data[p]);
          cx.beginPath(); cx.arc(x, y, 2.6, 0, 7); cx.fill();
          cx.globalAlpha = 0.35; cx.fillRect(x - 0.5, y0, 1, hgt); cx.globalAlpha = 1;
        }
      }
      cx.fillStyle = PAL.mute; cx.font = '10px ui-monospace, monospace';
      cx.fillText(label, 8, y0 + 13);
      cx.fillText(unit, 8, y0 + hgt - 6);
    }

    function draw() {
      fitCanvas(cv);
      const w = cv.clientWidth, h = cv.clientHeight;
      cx.fillStyle = PAL.paper; cx.fillRect(0, 0, w, h);
      if (!A) return;
      const to = Math.max(SPAN, Math.min(A.n, Math.round(cursor)));
      const from = to - SPAN;
      const gap = 10, hgt = (h - gap) / 2;
      const second = $('#bg-breath').checked;
      trace(0, hgt, A.ecgF, from, to, A.r, PAL.ink, 'ECG 0.5–40 Hz · R-peaks', 'ADC0 · GP26');
      if (second) trace(hgt + gap, hgt, A.br, from, to, A.breaths, PAL.trace, 'BCG breathing 0.1–0.7 Hz', 'ADC1 · GP27');
      else trace(hgt + gap, hgt, A.hb, from, to, A.j, PAL.trace, 'BCG heartbeat 1–10 Hz · J-peaks', 'ADC1 · GP27');
    }

    function liveStats() {
      if (!A) return;
      const t = cursor / FS;
      const rs = A.r.filter((p) => p <= cursor && p > cursor - 10 * FS);
      const js = A.j.filter((p) => p <= cursor && p > cursor - 10 * FS);
      const hr = (arr) => { if (arr.length < 3) return '—'; const d = []; for (let i = 1; i < arr.length; i++) d.push((arr[i] - arr[i - 1]) / FS); return (60 / g.BCGDSP.median(d)).toFixed(0) + ' bpm'; };
      const pair = A.pairs.filter(([r]) => r <= cursor).slice(-1)[0];
      $('#bg-live').innerHTML = [
        ['time', t.toFixed(1) + ' s / 90.0 s'],
        ['heart rate · ECG', hr(rs)],
        ['heart rate · BCG', hr(js)],
        ['beats so far', A.r.filter((p) => p <= cursor).length],
        ['last R→J', pair ? ((pair[1] - pair[0]) / FS * 1000).toFixed(0) + ' ms' : '—'],
      ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
      led.material.emissiveIntensity = rs.length && cursor - rs[rs.length - 1] < 12 ? 1.6 : 0.3;
    }

    function finalStats() {
      $('#bg-stats').innerHTML = [
        ['window', '90 s from t = 85 s of T16'],
        ['heart rate · ECG', A.hrEcg.toFixed(1) + ' bpm'],
        ['beats detected', A.r.length + ' R · ' + A.j.length + ' J'],
        ['beat sensitivity', (A.sensitivity * 100).toFixed(0) + '%'],
        ['beat PPV', (A.ppv * 100).toFixed(0) + '%'],
        ['R→J delay, median', A.rjMedian.toFixed(0) + ' ms'],
        ['breathing rate', A.breathRate.toFixed(1) + ' /min'],
        ['HR error, 10 s windows', 'MAE ' + A.mae.toFixed(1) + ' bpm'],
        ['within ±5 bpm', (A.within5 * 100).toFixed(0) + '% of ' + A.windows.length],
      ].map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
      $('#bg-wins').querySelector('tbody').innerHTML = A.windows.map((w) =>
        `<tr><td>${w.t.toFixed(0)}s</td><td>${w.hrE.toFixed(0)}</td><td>${w.hrB.toFixed(0)}</td><td class="${Math.abs(w.err) <= 5 ? 'ok' : 'bad'}">${w.err > 0 ? '+' : ''}${w.err.toFixed(0)}</td></tr>`).join('');
    }

    // ---- load the recording ------------------------------------------------------------------
    let dead = false;
    fetch(DATA).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }).then((buf) => {
      if (dead) return;
      const all = new Uint16Array(buf), n = all.length / 2;
      const bcg = new Uint16Array(n), ecg = new Uint16Array(n);
      for (let i = 0; i < n; i++) { bcg[i] = all[i * 2]; ecg[i] = all[i * 2 + 1]; }
      const t0 = performance.now();
      A = g.BCGDSP.analyse(bcg, ecg);
      cursor = SPAN;
      $('#bg-note').innerHTML = `This is <b>90 seconds of the real recording</b> from <code>data/T16_ecg.csv</code> — ECG and BCG sampled together at 250 Hz on one Pico 2 ADC. The bands, the detectors and the ±0.10–0.45 s matching window are the ones in <code>pc/analyze.py</code>; the whole analysis ran here in your browser in ${(performance.now() - t0).toFixed(0)} ms.`;
      finalStats();
    }).catch((e) => { if (!dead) { drawEmpty('could not load the recording: ' + e.message); $('#bg-note').textContent = 'The recording did not load (' + e.message + '), so the scope is empty.'; } });

    // ---- controls -------------------------------------------------------------------------------
    $('#bg-play').onclick = () => { playing = !playing; $('#bg-play').textContent = playing ? 'pause' : 'play'; };
    $('#bg-restart').onclick = () => { cursor = SPAN; };
    $('#bg-marks').onchange = draw; $('#bg-breath').onchange = draw;

    function loop(now) {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - last) / 1000); last = now;
      if (A && playing) {
        cursor += dt * FS * parseFloat($('#bg-speed').value);
        if (cursor >= A.n) cursor = SPAN;
      }
      draw(); liveStats();
    }
    raf = requestAnimationFrame(loop);
    return () => { dead = true; cancelAnimationFrame(raf); st.dispose(); };
  }

  g.Labs.bcg = { mount };
})(window);
