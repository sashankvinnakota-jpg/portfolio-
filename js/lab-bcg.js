/* lab-bcg.js — the BCG analog front end, v3.3, drawn from
 * hardware/bcg-frontend/schematics/bcg_v3_3_current.png.
 * Hover any part to see what it is and what it does to the signal.
 * Every value and every measured figure comes from that drawing. */
(function (g) {
  'use strict';
  const { html, fitCanvas } = g.Lab;

  // ---- measured test-point levels, from docs/scope_TP1_TP2.png and docs/scope_Ro.png ----
  const TP = {
    in:  { rms: 0.00707, dc: 0, label: 'piezo output', note: '2 Hz sine in, about 20 mV peak to peak' },
    tp1: { rms: 0.00727, dc: 0, label: 'TP1 · after the buffer', note: '7.27 mV RMS measured — the buffer gives gain ×1.01, it is there for impedance, not amplitude' },
    tp2: { rms: 0.711,   dc: 0, label: 'TP2 · after stage 2', note: '711 mV RMS measured — ×98 at 2 Hz, against a designed ×114' },
    tp3: { rms: 0.3198,  dc: 1.45, label: 'TP3 · the output to the Pico', note: '319.8 mV RMS sitting on 1.45 V DC, so the swing fits inside the ADC range' }
  };

  // ---- every part, with the arithmetic behind it ----
  const PARTS = {
    piezo: ['MiniSense 100', 'piezo cantilever', 'in',
      'A strip of piezo film with a mass on the end. When your heart ejects blood your whole body recoils a little, the beam flexes, and the film puts out a few millivolts. It behaves electrically like a small capacitor, which is what makes the next part hard.'],
    r1: ['R1', '2.2 MΩ', 'tp1',
      'The resistor that sets the input impedance — and on its own, 2.2 MΩ is nowhere near enough. A piezo is a capacitor, so it forms a high-pass with whatever resistance it sees. At 2.2 MΩ the corner would sit well above the heartbeat and the signal would be gone before it reached the op-amp. The bootstrap below is what rescues it.'],
    boot: ['Rt + Rb', '2.2 kΩ · 330 kΩ', 'tp1',
      'The bootstrap, and the cleverest part of the circuit. The buffer output drives the bottom of R1 through this divider, so node X follows the input at 330/(330+2.2) = 0.9934 of it. Only 0.66% of the signal appears across R1, which means it passes 0.66% of the current, which means it looks 150× bigger than it is: 2.2 MΩ behaves like 332 MΩ. That is the figure written on the drawing.'],
    ic1: ['IC1', 'TLV271 · unity buffer', 'tp1',
      'A rail-to-rail op-amp wired as a follower. It adds no gain at all — measured ×1.01. Its whole job is to present an enormous impedance to the piezo and a low one to everything after it, so later stages cannot load the sensor.'],
    cc: ['Cc', '1 µF film', 'tp2',
      'Blocks DC. With Rbias it sets the low corner at 1/(2π × 2.2 MΩ × 1 µF) = 0.072 Hz — low enough to pass breathing. It has to be film: an electrolytic leaks far too much at 0.07 Hz, and its leakage would simply become the signal.'],
    rbias: ['Rbias', '2.2 MΩ', 'tp2',
      'Pulls the node to ground so the next stage has a DC reference, and sets the 0.072 Hz corner together with Cc.'],
    rc: ['R2 + C1', '220 kΩ · 47 nF film', 'tp2',
      'A single-pole low-pass at 1/(2π × 220 kΩ × 47 nF) = 15.4 Hz. It comes before the gain, deliberately: anything above 15 Hz is mains hum, muscle noise or the sensor ringing, and amplifying it 114 times first would only make it harder to remove.'],
    ic2: ['IC2', 'TLV271 · non-inverting', 'tp2',
      'Where the signal actually becomes usable. Gain is 1 + Rf/Rg = 1 + 4.4 MΩ/39 kΩ ≈ ×114 by design, ×98 when measured at 2 Hz.'],
    rf: ['Rf', '2.2 MΩ + 2.2 MΩ', 'tp2',
      'The feedback leg, two resistors in series because 4.4 MΩ is not a standard value. Together with Rg it fixes the gain of this stage.'],
    rgcg: ['Rg + Cg', '39 kΩ · 22 µF', 'tp2',
      'The gain-setting leg to ground. Cg in series means the full ×114 only applies to AC — at DC the stage is a unity follower, so op-amp offset is not amplified into the rails. The capacitor puts a corner at 1/(2π × 39 kΩ × 22 µF) = 0.19 Hz.'],
    r3r4: ['R3 + R4', '4.7 kΩ · 10 kΩ', 'tp3',
      'The last bit of gain, inverting: −10/4.7 = ×2.13. Overall the chain comes to about ×210.'],
    r5r6: ['R5 + R6', '22 kΩ · 3.3 kΩ', 'tp3',
      'A divider off the 3.3 V rail holding the + input at 3.3 × 3.3/(22+3.3) = 0.43 V. Through an inverting stage that lifts the output to 0.43 × (1 + 10/4.7) = 1.35 V. The Pico ADC cannot read below zero, so the signal has to sit in the middle of the range before it arrives.'],
    ic3: ['IC3', 'TLV271 · inverting', 'tp3',
      'The output stage: the last ×2.13 and the level shift, in one amplifier.'],
    ro: ['Ro', '1.1 kΩ', 'tp3',
      'A series resistor on the way out to GP27. It limits current into the ADC input and damps the cable, which stops the sampling edge ringing back into the amplifier.']
  };

  const STAGE_OF = { piezo: 0, r1: 0, boot: 0, ic1: 0, cc: 1, rbias: 1, rc: 1, ic2: 1, rf: 1, rgcg: 1, r3r4: 2, r5r6: 2, ic3: 2, ro: 2 };

  // ---- svg building blocks -------------------------------------------------------------------
  function res(x, y, w, horiz, label, val, id, left) {
    const n = 6, s = w / n;
    let d = horiz ? `M${x} ${y}h${s * 0.6}` : `M${x} ${y}v${s * 0.6}`;
    for (let i = 0; i < n; i++) {
      const a = x + (horiz ? s * 0.6 + i * s * 0.63 : 0), b = y + (horiz ? 0 : s * 0.6 + i * s * 0.63);
      d += horiz ? `l${s * 0.315} ${i % 2 ? 7 : -7}l${s * 0.315} ${i % 2 ? -7 : 7}` : `l${i % 2 ? 7 : -7} ${s * 0.315}l${i % 2 ? -7 : 7} ${s * 0.315}`;
    }
    d += horiz ? `h${s * 0.6}` : `v${s * 0.6}`;
    return `<g class="pt" data-p="${id}"><path d="${d}"/>${lab(horiz ? x + w / 2 : (left ? x - 13 : x + 13), horiz ? y - 24 : y + w / 2, label, val, horiz, left)}
      <rect class="hit" x="${horiz ? x : x - 16}" y="${horiz ? y - 16 : y}" width="${horiz ? w : 32}" height="${horiz ? 32 : w}"/></g>`;
  }
  const lab = (x, y, label, val, centre, left) => {
    const a = centre ? 'middle' : (left ? 'end' : 'start');
    return `<text class="ref" x="${x}" y="${y}" text-anchor="${a}">${label}</text>` +
      (val ? `<text class="val" x="${x}" y="${y + 12}" text-anchor="${a}">${val}</text>` : '');
  };
  function cap(x, y, horiz, label, val, id, pol, ldy) {
    const d = horiz ? `M${x} ${y}h16M${x + 16} ${y - 13}v26M${x + 23} ${y - 13}v26M${x + 23} ${y}h16`
                    : `M${x} ${y}v16M${x - 13} ${y + 16}h26M${x - 13} ${y + 23}h26M${x} ${y + 23}v16`;
    return `<g class="pt" data-p="${id}"><path d="${d}"/>${pol ? `<text class="val" x="${x + 16}" y="${y - 18}">+</text>` : ''}
      ${lab(horiz ? x + 20 : x + 18, horiz ? y - 26 : y + 20 + (ldy || 0), label, val, horiz)}
      <rect class="hit" x="${horiz ? x : x - 18}" y="${horiz ? y - 18 : y}" width="${horiz ? 39 : 36}" height="${horiz ? 36 : 39}"/></g>`;
  }
  const gnd = (x, y) => `<path d="M${x} ${y}v12M${x - 11} ${y + 12}h22M${x - 7} ${y + 17}h14M${x - 3} ${y + 22}h6"/>`;
  function amp(x, y, name, sub, id) {
    return `<g class="pt" data-p="${id}"><path d="M${x} ${y - 34}L${x + 58} ${y}L${x} ${y + 34}Z" class="body"/>
      <text class="pin" x="${x + 9}" y="${y - 12}">+</text><text class="pin" x="${x + 9}" y="${y + 20}">−</text>
      <text class="ref" x="${x + 16}" y="${y - 44}">${name}</text><text class="val" x="${x + 16}" y="${y - 32}">${sub}</text>
      <rect class="hit" x="${x}" y="${y - 36}" width="60" height="72"/></g>`;
  }
  const node = (x, y) => `<circle class="jn" cx="${x}" cy="${y}" r="4"/>`;
  const tp = (x, y, n) => `<g class="tp"><circle cx="${x}" cy="${y}" r="5"/><text x="${x}" y="${y - 12}" text-anchor="middle">TP${n}</text></g>`;

  function schematic() {
    const W = [];
    // ---------- stage 1 : bootstrapped buffer ----------
    W.push(`<g class="stage" data-s="0">`);
    W.push(`<rect class="zone" x="18" y="40" width="268" height="390" rx="3"/>`);
    W.push(`<text class="zl" x="28" y="60">1 · buffer — 332 MΩ effective</text>`);
    W.push(`<g class="pt" data-p="piezo"><rect class="body" x="30" y="150" width="44" height="30" rx="2"/>
      <path d="M36 158h32M36 166h32" class="thin"/><text class="ref" x="30" y="143">MiniSense 100</text>
      <rect class="hit" x="26" y="140" width="56" height="48"/></g>`);
    W.push(`<path d="M74 165h46"/>`, node(120, 165), `<path d="M120 165h30"/>`);
    W.push(res(120, 180, 70, false, 'R1', '2.2 MΩ', 'r1', true));
    W.push(node(120, 250), res(120, 265, 60, false, 'Rb', '330 kΩ', 'boot', true), gnd(120, 325));
    W.push(`<text class="nd" x="100" y="246">X</text>`);
    W.push(amp(150, 180, 'IC1', 'TLV271', 'ic1'));
    W.push(`<path d="M150 200h-16v40h78v-40h-4"/>`);                 // follower feedback
    W.push(`<path d="M208 180h48"/>`, node(240, 180), tp(258, 180, 1));
    W.push(`<path d="M240 180v92"/>`, `<path d="M120 250v22h60"/>`, res(180, 272, 60, true, 'Rt', '2.2 kΩ', 'boot'));
    W.push(`</g>`);
    // ---------- stage 2 : block, filter, gain ----------
    W.push(`<g class="stage" data-s="1">`);
    W.push(`<rect class="zone" x="296" y="40" width="330" height="390" rx="3"/>`);
    W.push(`<text class="zl" x="306" y="60">2 · 0.072–15.4 Hz, then ×114</text>`);
    W.push(`<path d="M266 180h40"/>`, cap(306, 180, true, 'Cc', '1 µF film', 'cc'), `<path d="M345 180h25"/>`);
    W.push(node(370, 180), res(370, 195, 60, false, 'Rbias', '2.2 MΩ', 'rbias'), gnd(370, 255));
    W.push(`<path d="M370 180h20"/>`, res(390, 180, 70, true, 'R2', '220 kΩ', 'rc'), `<path d="M460 180h20"/>`);
    W.push(node(480, 180), cap(480, 195, false, 'C1', '47 nF film', 'rc', false, 26), gnd(480, 250));
    W.push(`<path d="M480 180h36"/>`);
    W.push(amp(516, 180, 'IC2', 'TLV271', 'ic2'));
    W.push(`<path d="M516 200h-18v108"/>`, node(498, 308));
    W.push(res(508, 308, 66, true, 'Rf', '4.4 MΩ', 'rf'));
    W.push(`<path d="M574 308v-128"/>`);
    W.push(res(498, 322, 44, false, 'Rg', '39 kΩ', 'rgcg'));
    W.push(cap(498, 366, false, 'Cg', '22 µF', 'rgcg', true), gnd(498, 405));
    W.push(`</g>`);
    // ---------- stage 3 : inverting gain + level shift ----------
    W.push(`<g class="stage" data-s="2">`);
    W.push(`<rect class="zone" x="636" y="40" width="330" height="390" rx="3"/>`);
    W.push(`<text class="zl" x="646" y="60">3 · ×2.13 and level shift</text>`);
    W.push(`<path d="M574 180h52"/>`, node(610, 180), tp(610, 180, 2), `<path d="M610 180h36"/>`);
    W.push(res(646, 180, 64, true, 'R3', '4.7 kΩ', 'r3r4'), `<path d="M710 180h16"/>`);
    W.push(node(726, 180), `<path d="M726 180h30"/>`);
    W.push(`<path d="M726 180v-62h120v62"/>`, res(756, 118, 64, true, 'R4', '10 kΩ', 'r3r4'));
    W.push(amp(756, 200, 'IC3', 'TLV271', 'ic3'));
    W.push(`<path d="M756 220h-30"/>`);                              // + input from the divider
    W.push(`<path d="M726 220v40"/>`, node(726, 260));
    W.push(`<text class="nd" x="648" y="252">3V3</text>`, `<path d="M674 258h6"/>`);
    W.push(res(680, 260, 46, true, 'R5', '22 kΩ', 'r5r6'));
    W.push(res(726, 275, 50, false, 'R6', '3.3 kΩ', 'r5r6'), gnd(726, 325));
    W.push(`<path d="M814 200h22"/>`, node(836, 200), tp(836, 200, 3), `<path d="M836 200h24"/>`);
    W.push(res(860, 200, 60, true, 'Ro', '1.1 kΩ', 'ro'));
    W.push(`<path d="M920 200h10"/><circle class="jn" cx="934" cy="200" r="4" fill="none"/>`);
    W.push(`<text class="out" x="930" y="186">BCG_FINAL</text><text class="out2" x="930" y="222">Pico GP27</text>`);
    W.push(`</g>`);
    return W.join('');
  }

  function mount(root) {
    root.innerHTML = '';
    root.classList.add('auto-h');
    const L = html(`
      <div class="lab-layout wide">
        <div class="stage-col">
          <div class="sch-wrap" id="bg-sch"><svg viewBox="0 0 1000 450" id="bg-svg" role="img" aria-label="The BCG analog front end, three stages">${schematic()}</svg></div>
        </div>
        <aside class="side">
          <div class="tabs"><button data-t="chain" class="on">Signal chain</button><button data-t="det">Detection</button></div>
          <div class="pane on" data-p="chain">
            <div class="note" id="bg-hint">Hover any part of the circuit — or tap it — to see what it is and what it does to the signal. Every value here is from the v3.3 drawing in the repository, and the levels are the ones measured on the bench.</div>
            <div class="partcard" id="bg-card" hidden>
              <h4><span id="bg-pname"></span><em id="bg-pval"></em></h4>
              <p id="bg-ptext"></p>
            </div>
            <div class="wave" id="bg-wavebox">
              <div class="wave-head"><b id="bg-wname">signal at the input</b><span id="bg-wnote"></span></div>
              <canvas id="bg-wave"></canvas>
            </div>
          </div>
          <div class="pane" data-p="det">
            <div class="note">14 seconds of the real recording — <code>data/T16_ecg.csv</code> from t = 53 s. The ECG is the reference; the BCG is what the circuit above produced. Marks are the detections made by <code>pc/analyze.py</code>.</div>
            <div class="kv" id="bg-dstats"></div>
            <canvas id="bg-det"></canvas>
            <div class="note small">A J-peak counts as matched when it falls 0.10–0.45 s after an R-peak, the shaded band. In this stretch 93% of beats match. Across the whole 177-second recording it is nearer 55%, because the amplitude drifts as a person settles and one fixed threshold cannot follow it.</div>
          </div>
        </aside>
      </div>`);
    root.appendChild(L);
    const $ = (s) => L.querySelector(s);

    L.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
      L.querySelectorAll('.tabs button').forEach((x) => x.classList.toggle('on', x === b));
      L.querySelectorAll('.pane').forEach((p) => p.classList.toggle('on', p.dataset.p === b.dataset.t));
      show(null);
      if (b.dataset.t === 'det') drawDet();
    });

    // ---- hover ------------------------------------------------------------------------------
    const svg = $('#bg-svg');
    let active = null;
    function show(id) {
      if (id === active) return;
      active = id;
      svg.querySelectorAll('.pt').forEach((n) => n.classList.toggle('on', n.dataset.p === id));
      svg.querySelectorAll('.stage').forEach((n) => n.classList.toggle('dim', id && +n.dataset.s !== STAGE_OF[id]));
      if (!id) { $('#bg-card').hidden = true; $('#bg-hint').hidden = false; drawWave('in'); return; }
      const [name, val, point, text] = PARTS[id];
      $('#bg-card').hidden = false; $('#bg-hint').hidden = true;
      $('#bg-pname').textContent = name; $('#bg-pval').textContent = val; $('#bg-ptext').textContent = text;
      drawWave(point);
    }
    svg.addEventListener('pointermove', (e) => { const p = e.target.closest('.pt'); show(p ? p.dataset.p : null); });
    svg.addEventListener('pointerleave', () => show(null));
    svg.addEventListener('click', (e) => { const p = e.target.closest('.pt'); if (p) show(p.dataset.p); });

    // ---- the 2 Hz sine, at the level measured at each test point -----------------------------
    const order = ['in', 'tp1', 'tp2', 'tp3'];
    function drawWave(point) {
      const cv = $('#bg-wave'), cx = cv.getContext('2d'), PAL = g.PAL;
      fitCanvas(cv);
      const w = cv.clientWidth, h = cv.clientHeight, t = TP[point];
      $('#bg-wname').textContent = t.label; $('#bg-wnote').textContent = t.note;
      cx.fillStyle = PAL.paper; cx.fillRect(0, 0, w, h);
      const prev = order[Math.max(0, order.indexOf(point) - 1)];
      const peak = Math.max(TP[point].rms, 1e-6) * Math.SQRT2;
      const span = Math.max(peak * 1.5, (t.dc ? 0.9 : peak * 1.5));
      const mid = t.dc ? h * 0.58 : h / 2;
      const Y = (v) => mid - v / span * (h * 0.40);
      cx.strokeStyle = PAL.dark ? 'rgba(233,230,223,.12)' : 'rgba(22,24,28,.09)'; cx.lineWidth = 1;
      for (let k = 0; k <= 8; k++) { const x = w * k / 8; cx.beginPath(); cx.moveTo(x, 8); cx.lineTo(x, h - 8); cx.stroke(); }
      cx.beginPath(); cx.moveTo(0, mid); cx.lineTo(w, mid); cx.stroke();
      // the stage before, faint, so the change is visible
      if (prev !== point) {
        cx.strokeStyle = PAL.mute; cx.globalAlpha = 0.35; cx.setLineDash([3, 3]); cx.lineWidth = 1.2; cx.beginPath();
        for (let i = 0; i <= w; i++) { const v = TP[prev].rms * Math.SQRT2 * Math.sin(i / w * Math.PI * 4); const y = Y(v); i ? cx.lineTo(i, y) : cx.moveTo(i, y); }
        cx.stroke(); cx.setLineDash([]); cx.globalAlpha = 1;
      }
      cx.strokeStyle = PAL.acc; cx.lineWidth = 2; cx.beginPath();
      for (let i = 0; i <= w; i++) { const v = peak * Math.sin(i / w * Math.PI * 4); const y = Y(v); i ? cx.lineTo(i, y) : cx.moveTo(i, y); }
      cx.stroke();
      cx.fillStyle = PAL.mute; cx.font = '10px ui-monospace, monospace';
      const amp = t.rms >= 0.1 ? (t.rms * 1000).toFixed(0) + ' mV RMS' : (t.rms * 1000).toFixed(2) + ' mV RMS';
      cx.fillText(amp, 8, 16);
      if (t.dc) { cx.fillText('on ' + t.dc.toFixed(2) + ' V DC', 8, h - 8); }
      if (prev !== point) { cx.globalAlpha = .7; cx.fillText('dashed: ' + TP[prev].label, w - 8 - cx.measureText('dashed: ' + TP[prev].label).width, h - 8); cx.globalAlpha = 1; }
    }

    // ---- detection view ------------------------------------------------------------------------
    let clip = null;
    function getClip() {
      if (clip || !g.BCG_CLIP) return clip;
      const C = g.BCG_CLIP;
      const un = (b64, scale) => {
        const bin = atob(b64), n = bin.length / 2, out = new Float64Array(n), dv = new DataView(new ArrayBuffer(2));
        for (let i = 0; i < n; i++) { dv.setUint8(0, bin.charCodeAt(i * 2)); dv.setUint8(1, bin.charCodeAt(i * 2 + 1)); out[i] = dv.getInt16(0, true) / 32000 * scale; }
        return out;
      };
      clip = { fs: C.fs, ecg: un(C.ecg, C.ecgScale), bcg: un(C.bcg, C.bcgScale), r: C.r, j: C.j };
      return clip;
    }
    function drawDet() {
      const C = getClip(); const cv = $('#bg-det'), cx = cv.getContext('2d'), PAL = g.PAL;
      if (!C) { return; }
      fitCanvas(cv);
      const w = cv.clientWidth, h = cv.clientHeight, n = C.ecg.length, gap = 8, hh = (h - gap) / 2;
      cx.fillStyle = PAL.paper; cx.fillRect(0, 0, w, h);
      const X = (i) => i / n * w;
      const band = (r) => { const a = X(r + 0.10 * C.fs), b = X(r + 0.45 * C.fs); cx.fillStyle = PAL.acc; cx.globalAlpha = .08; cx.fillRect(a, hh + gap, b - a, hh); cx.globalAlpha = 1; };
      const row = (y0, data, peaks, colour, title) => {
        let lo = Infinity, hi = -Infinity;
        for (const v of data) { if (v < lo) lo = v; if (v > hi) hi = v; }
        const Y = (v) => y0 + hh - (v - lo) / (hi - lo || 1) * hh * 0.88 - hh * 0.06;
        cx.strokeStyle = colour; cx.lineWidth = 1.2; cx.beginPath();
        for (let i = 0; i < n; i++) { const x = X(i), y = Y(data[i]); i ? cx.lineTo(x, y) : cx.moveTo(x, y); }
        cx.stroke();
        cx.fillStyle = PAL.acc;
        for (const p of peaks) { cx.beginPath(); cx.arc(X(p), Y(data[p]), 2.8, 0, 7); cx.fill(); }
        cx.fillStyle = PAL.mute; cx.font = '10px ui-monospace, monospace'; cx.fillText(title, 6, y0 + 12);
      };
      C.r.forEach(band);
      row(0, C.ecg, C.r, PAL.ink, 'ECG 0.5–40 Hz · R-peaks');
      row(hh + gap, C.bcg, C.j, PAL.trace, 'BCG 1–10 Hz · J-peaks · shaded = where a J may count');
      let matched = 0;
      for (const r of C.r) if (C.j.some((j) => j >= r + 0.10 * C.fs && j <= r + 0.45 * C.fs)) matched++;
      $('#bg-dstats').innerHTML = [['beats in view', C.r.length], ['J-peaks found', C.j.length],
        ['matched', matched + ' of ' + C.r.length], ['in this stretch', Math.round(100 * matched / C.r.length) + '%']]
        .map(([k, v]) => `<div><span>${k}</span><b>${v}</b></div>`).join('');
    }

    drawWave('in');
    const onResize = () => { drawWave(active ? PARTS[active][2] : 'in'); if ($('.pane[data-p="det"]').classList.contains('on')) drawDet(); };
    addEventListener('resize', onResize);
    return () => { removeEventListener('resize', onResize); root.classList.remove('auto-h'); };
  }

  g.Labs.bcg = { mount };
})(window);
