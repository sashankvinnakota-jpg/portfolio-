/* lab-dunk.js -- ROS 2 ArUco route. The staged approach, its thresholds and the tag 4 -> tag 5
   state machine are ported from src/mobrob/mobrob/mobrob/aruco_follower.py and aruco_route.py.
   Wheels, camera and arm are simulated; odometry drift on the blind legs is modelled. */
(function (g) {
  'use strict';
  const { html, fitCanvas, logger, slider, tabs } = g.Lab;

  /* --- STAGED_DEFAULTS / DEFAULTS, verbatim from aruco_follower.py -------------------------- */
  const P = {
    approach_distance: 0.25, skip_margin: 0.05,
    measure_frames: 5, measure_window: 1.5, measure_spread: 0.03, measure_settle: 0.4,
    turn_tolerance: 0.03, kp_turn: 2.0, w_min: 0.15,
    kp_drive: 1.0, v_min: 0.03, k_heading: 2.0, position_tolerance: 0.005,
    stop_distance: 0.05, v_max: 0.10, v_max_rev: 0.05, w_max: 0.5,
    kp_dist: 0.8, kp_head: 2.0,                 // continuous-mode PID (comparison only)
    scan_angle: 45 * Math.PI / 180,             // startup_scan_degrees, from the launch file
    cam_fwd: 0.19,                              // camera_ahead_of_axle
    tag_side: 0.061,                            // marker_side_length
    near_limit: 0.095,                          // a 6.1 cm tag stops being detected at ~9-10 cm
    far_limit: 2.4, fov: 23.1 * Math.PI / 180,  // atan(160/375): half the horizontal frame
    f: 375, imgW: 320, imgH: 240,               // +-8 cm visible at 25 cm, per the code comment
    tag_rise: 0.035,                            // the tag sits 3.5 cm above the lens axis
    reverse_distance: 0.15, tag5_stop: 0.14, pickup_pause: 3.0,   // aruco_route.json
    lost_timeout: 0.5,                          // s without a sighting -> stop (search_omega and blind_range are 0)
    rate: 20,
  };
  const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const TAGS = { 4: { x: 1.40, y: 0.44, th: Math.PI * 0.86 }, 5: { x: 1.74, y: 1.20, th: -Math.PI * 0.62 } };
  const START = { x: 0.26, y: 0.88, th: -0.30 };

  function mount(root) {
    root.innerHTML = '';
    const L = html(`
      <div class="lab-layout">
        <div class="stage-col">
          <div class="stage" id="dk-stage" style="flex:0 0 62%">
            <div class="stage-hint">top view — tag 4 is the ball stand, tag 5 the hoop</div>
            <div class="stage-tools"><button id="dk-run">pause</button><button id="dk-reset">reset</button></div>
            <canvas id="dk-cv"></canvas>
          </div>
          <div class="scope-wrap view" style="flex:0 0 38%"><canvas id="dk-cam"></canvas><div class="viewhint">what the camera sees — the monitor the robot serves on :8080</div></div>
        </div>
        <aside class="side">
          <div class="tabs"><button data-t="run" class="on">Route</button><button data-t="why">Why it stops</button></div>
          <div class="pane on" data-p="run">
            <div class="note">Find the ball stand, pick the ball up, reverse, find the hoop, dunk it. The robot never looks and drives at the same time: it stops, takes a fix, then drives <b>blind on odometry</b> to a point it has already chosen.</div>
            <div class="kv" id="dk-kv"></div>
            <div class="btnrow" style="margin-top:12px"><button id="dk-mode">approach: STAGED</button></div>
            ${slider('wheel error (odometry drift)', 'dk-err', 0, 10, 0.5, 5, ' %')}
            ${slider('playback', 'dk-spd', 0.5, 4, 0.5, 1, '×')}
            <div class="log small" id="dk-log"></div>
          </div>
          <div class="pane" data-p="why"><div class="pipe">
            <div class="stagecard"><b>Stop, then look</b><p>The first version tracked the ball by colour and could never stop where the arm could reach. Tags fixed the distance, but only if the picture is sharp: a moving camera gives a smeared tag, and a smeared tag gives a confidently wrong distance. Detection is switched off while the wheels turn — <code>wants_camera</code> is false unless the robot is stopped.</p></div>
            <div class="stagecard"><b>A fix is five frames</b><i>measure_frames 5</i><p>One sighting is not a measurement. Five are needed inside a 1.5 s window, all within 3 cm of their median, and only after 0.4 s of standing still so the blur has cleared.</p></div>
            <div class="stagecard"><b>Stage at 25 cm</b><i>approach_distance 0.25</i><p>Not a round number by choice. At 20 cm the camera's vertical field of view clipped the top of the tag, which sits 3.5 cm above the lens axis.</p></div>
            <div class="stagecard"><b>Turn slowly</b><i>w_max 0.5 rad/s</i><p>At 1.0 rad/s the image smeared enough to lose the tag mid-turn.</p></div>
            <div class="stagecard"><b>The last leg is always blind</b><p>A 6.1 cm tag stops being detectable at about 9–10 cm, and the robot has to finish closer than that. So the final ~22 cm runs on odometry alone. At 5% wheel error that lands about a centimetre off — close enough for the arm to take over.</p></div>
            <div class="stagecard"><b>Try the other one</b><p>Switch to CONTINUOUS and the robot tracks the tag while driving. Watch where it stops: the tag dissolves at about 9 cm, there is no blind fallback, so it holds there and never reaches the 5 cm it was asked for. The arm cannot close that gap.</p></div>
          </div></div>
        </aside>
      </div>`);
    root.appendChild(L); tabs(L);
    const $ = (s) => L.querySelector(s), log = logger($('#dk-log'), 60);
    const cv = $('#dk-cv'), ctx = cv.getContext('2d');
    const cvc = $('#dk-cam'), cc = cvc.getContext('2d');

    /* --- state ------------------------------------------------------------------------------ */
    let S, running = true, staged = true, wheelErr = 0.05, speed = 1;

    function reset() {
      S = {
        R: { ...START }, O: { ...START },            // true pose, and the pose odometry believes
        t: 0, state: 'measure', since: 0, mode: 'waiting for tag',
        target_id: 4, phase: 'pickup', tag: null, samples: [], measurements: 0,
        goal: null, next: null, scanDir: 1, scanSaw: false, startHead: START.th,
        v: 0, w: 0, trail: [], fixes: [], carrying: false, arm: 0, pauseUntil: null, lastSeen: -99, lostLogged: false,
        stage: true, scanTravel: 0,          // tag 5 has no tag5_approach_distance, so no staging leg
        revFrom: null, done: false, ball: { x: TAGS[4].x + 0.1 * Math.cos(TAGS[4].th), y: TAGS[4].y + 0.1 * Math.sin(TAGS[4].th) },
      };
      $('#dk-log').innerHTML = '';
      log('launch aruco_follow.launch.py  approach:=' + (staged ? 'staged' : 'continuous'));
    }

    const camXY = (p) => ({ x: p.x + P.cam_fwd * Math.cos(p.th), y: p.y + P.cam_fwd * Math.sin(p.th) });
    const camToTag = () => { const c = camXY(S.O); return S.tag ? Math.hypot(S.tag.x - c.x, S.tag.y - c.y) : Infinity; };

    // odometry frame -> world frame, through the robot's accumulated drift
    function toWorld(p) {
      const d = S.R.th - S.O.th, c = Math.cos(d), s = Math.sin(d), dx = p.x - S.O.x, dy = p.y - S.O.y;
      return { x: S.R.x + dx * c - dy * s, y: S.R.y + dx * s + dy * c };
    }

    /* --- the camera ------------------------------------------------------------------------- */
    // true geometry decides whether the tag is seen; the reading comes back in the odometry frame
    function sight() {
      const T = TAGS[S.target_id], c = camXY(S.R);
      const dx = T.x - c.x, dy = T.y - c.y, d = Math.hypot(dx, dy);
      if (d < P.near_limit || d > P.far_limit) return null;
      if (Math.abs(wrap(Math.atan2(dy, dx) - S.R.th)) > P.fov) return null;
      if (Math.abs(wrap(Math.atan2(-dy, -dx) - T.th)) > 1.15) return null;   // tag face turned away
      const blur = Math.abs(S.v) * 0.55 + Math.abs(S.w) * 0.10;              // motion smears the corners
      const n = 0.004 + blur, rng = (Math.random() - 0.5) * 2;
      const dd = d + n * rng * d * 0.6, ang = Math.atan2(dy, dx) - S.R.th + n * rng * 0.5;
      const co = camXY(S.O), a = ang + S.O.th;
      return { x: co.x + dd * Math.cos(a), y: co.y + dd * Math.sin(a) };
    }

    function measurement() {
      if (S.t - S.since < P.measure_settle) return null;
      const s = sight();
      if (s) S.samples.push({ t: S.t, ...s });
      S.samples = S.samples.filter((p) => S.t - p.t <= P.measure_window);
      if (S.samples.length < P.measure_frames) return null;
      const med = (k) => { const a = S.samples.map((p) => p[k]).sort((x, y) => x - y); return a[a.length >> 1]; };
      const mx = med('x'), my = med('y');
      if (S.samples.some((p) => Math.hypot(p.x - mx, p.y - my) > P.measure_spread)) return null;
      return { x: mx, y: my };
    }

    /* --- motion primitives ------------------------------------------------------------------ */
    const stop = () => { S.v = 0; S.w = 0; };
    function turnTo(th, maxw) {
      const e = wrap(th - S.O.th);
      if (Math.abs(e) < P.turn_tolerance) { stop(); return true; }
      let w = clamp(P.kp_turn * e, -(maxw || P.w_max), maxw || P.w_max);
      if (Math.abs(w) < P.w_min) w = Math.sign(e) * P.w_min;
      S.v = 0; S.w = w; return false;
    }
    const turnToward = (p) => turnTo(Math.atan2(p.y - S.O.y, p.x - S.O.x));
    function driveTo(p, rev) {
      const dx = p.x - S.O.x, dy = p.y - S.O.y, d = Math.hypot(dx, dy);
      const ahead = dx * Math.cos(S.O.th) + dy * Math.sin(S.O.th);
      if (d < P.position_tolerance || (!rev && ahead <= 0)) { stop(); return true; }
      S.v = clamp(P.kp_drive * d, P.v_min, P.v_max);
      S.w = clamp(P.k_heading * wrap(Math.atan2(dy, dx) - S.O.th), -P.w_max, P.w_max);
      return false;
    }
    // the point the axle must reach for the camera to sit `gap` from the tag
    function pointBeforeTag(gap) {
      const c = camXY(S.O), dx = S.tag.x - c.x, dy = S.tag.y - c.y, d = Math.hypot(dx, dy) || 1;
      const ux = dx / d, uy = dy / d;
      return { x: S.tag.x - ux * (gap + P.cam_fwd), y: S.tag.y - uy * (gap + P.cam_fwd) };
    }
    function enter(st) { S.state = st; S.since = S.t; if (st === 'measure' || st === 'remeasure') S.samples = []; }

    /* --- the follower ----------------------------------------------------------------------- */
    function follow(stopDist) {
      if (S.state === 'measure' || S.state === 'remeasure') {
        stop();
        S.mode = S.state === 'remeasure' ? 're-measuring tag'
          : (S.samples.length ? 'measuring tag' : 'waiting for tag');
        const t = measurement();
        if (t) {
          S.tag = t; S.measurements++;
          S.fixes.push({ ...toWorld(t), t: S.t });
          if (S.state === 'measure' && S.stage && camToTag() > P.approach_distance + P.skip_margin) {
            S.goal = pointBeforeTag(P.approach_distance); S.next = 'drive_stage';
            log(`fix ${S.measurements}: tag ${S.target_id} at ${(camToTag() * 100).toFixed(0)} cm -> staging point`);
          } else {
            S.goal = { x: S.tag.x, y: S.tag.y }; S.next = 'drive_final';
            log(`fix ${S.measurements}: tag ${S.target_id} at ${(camToTag() * 100).toFixed(0)} cm -> final approach`);
          }
          enter('turn');
        } else if (S.measurements === 0 && S.t - S.since >= P.measure_settle + P.measure_window) {
          S.scanSaw = false; enter('scan');
        }
      } else if (S.state === 'scan') {
        S.mode = 'scanning ' + (S.scanDir < 0 ? 'right' : 'left') + ' for target tag';
        if (S.scanSaw) { stop(); S.mode = 'confirming target tag'; enter('measure'); }
        else {
          if (sight()) S.scanSaw = true;
          if (turnTo(S.startHead + S.scanDir * P.scan_angle, Math.min(0.25, P.w_max))) { S.scanDir *= -1; enter('measure'); }
        }
      } else if (S.state === 'turn') {
        S.mode = S.next === 'drive_stage' ? 'turning to staging point' : 'aligning to tag';
        if (turnToward(S.goal)) {
          if (S.next === 'drive_final') S.goal = pointBeforeTag(stopDist);
          enter(S.next);
        }
      } else if (S.state === 'drive_stage') {
        S.mode = 'driving to staging point (blind)';
        if (driveTo(S.goal)) { log('at staging point — stopping to look again'); enter('remeasure'); }
      } else if (S.state === 'drive_final') {
        S.mode = 'final approach (blind)';
        if (driveTo(S.goal)) { enter('arrived'); return true; }
      } else if (S.state === 'arrived') { stop(); S.mode = 'ARRIVED'; return true; }
      return false;
    }

    // the original approach, kept for comparison: track the tag while driving
    function followContinuous(stopDist) {
      const s = sight();
      if (s) { S.tag = S.tag ? { x: S.tag.x * 0.7 + s.x * 0.3, y: S.tag.y * 0.7 + s.y * 0.3 } : s; S.lastSeen = S.t; S.lostLogged = false; }
      if (!S.tag) { S.mode = 'waiting for tag'; stop(); return false; }
      // blind_range and search_omega are both 0: the robot only moves while it can see the tag
      if (S.t - S.lastSeen > P.lost_timeout) {
        stop(); S.mode = 'target lost — holding';
        if (!S.lostLogged) { S.lostLogged = true; log(`tag ${S.target_id} lost at ${(camToTag() * 100).toFixed(0)} cm — a 6.1 cm tag stops resolving near 9 cm`); }
        return false;
      }
      const e = camToTag() - stopDist;
      const c = camXY(S.O), head = wrap(Math.atan2(S.tag.y - c.y, S.tag.x - c.x) - S.O.th);
      S.mode = 'continuous tracking';
      if (Math.abs(e) < 0.01 && Math.abs(head) < 0.05) { stop(); S.mode = 'ARRIVED'; return true; }
      S.v = clamp(P.kp_dist * e, -P.v_max_rev, P.v_max);
      S.w = clamp(P.kp_head * head, -P.w_max, P.w_max);
      return false;
    }

    /* --- the route -------------------------------------------------------------------------- */
    function route(dt) {
      const step = staged ? follow : followContinuous;
      if (S.phase === 'pickup') {
        if (step(P.stop_distance)) {
          if (S.pauseUntil === null) { S.pauseUntil = S.t + P.pickup_pause; log(`ID 4 ARRIVED | holding ${P.pickup_pause}s before pickup`); }
          S.mode = 'ARRIVED — arm picking up';
          S.arm = Math.min(1, S.arm + dt / 1.2);
          if (S.arm >= 1) S.carrying = true;
          if (S.t >= S.pauseUntil) { log('ball lifted — reversing ' + (P.reverse_distance * 100).toFixed(0) + ' cm'); S.phase = 'reverse'; S.revFrom = { ...S.O }; S.pauseUntil = null; S.arm = 0; }
        }
      } else if (S.phase === 'reverse') {
        S.mode = 'reversing on odometry';
        const gone = Math.hypot(S.O.x - S.revFrom.x, S.O.y - S.revFrom.y);
        if (gone >= P.reverse_distance) {
          stop(); S.phase = 'scan5'; S.target_id = 5; S.tag = null; S.samples = []; S.measurements = 0;
          S.stage = false; S.scanTravel = 0; log('ID 5 | sweeping for tag');
        } else { S.v = -P.v_max_rev; S.w = 0; }
      } else if (S.phase === 'scan5') {
        const left = Math.PI * 2 - S.scanTravel;
        if (sight()) { stop(); log('tag 5 sighted — stopping to measure'); S.phase = 'dropoff'; S.startHead = S.O.th; enter('measure'); }
        else if (left <= P.turn_tolerance) { stop(); log('ID 5 | full sweep complete, waiting for tag'); S.phase = 'dropoff'; S.startHead = S.O.th; enter('measure'); }
        else {
          S.mode = 'ID 5 | scanning right for tag';
          S.v = 0; S.w = -Math.min(0.25, P.w_max, Math.sqrt(2 * 3.0 * left));
          S.scanTravel += Math.abs(S.w) * dt;
        }
      } else if (S.phase === 'dropoff') {
        if (step(P.tag5_stop)) {
          S.mode = 'ARRIVED — arm dunking';
          S.arm = Math.min(1, S.arm + dt / 1.2);
          if (S.arm >= 1 && S.carrying) {
            S.carrying = false; S.done = true;
            const c = camXY(S.R); S.ball = { x: c.x + 0.09 * Math.cos(S.R.th), y: c.y + 0.09 * Math.sin(S.R.th) };
            log('ID 5 ARRIVED | ball dunked — dance next');
          }
          if (S.done) S.mode = 'ID 5 ARRIVED | ball dunked';
        }
      }
    }

    /* --- integrate: odometry believes the command, the wheels do something slightly else ----- */
    function integrate(dt) {
      S.O.x += S.v * Math.cos(S.O.th) * dt; S.O.y += S.v * Math.sin(S.O.th) * dt; S.O.th = wrap(S.O.th + S.w * dt);
      const ke = 1 - wheelErr, kd = wheelErr * 1.4;          // scale error, plus a pull to one side
      S.R.x += S.v * ke * Math.cos(S.R.th) * dt; S.R.y += S.v * ke * Math.sin(S.R.th) * dt;
      S.R.th = wrap(S.R.th + (S.w * (1 - wheelErr * 0.5) + S.v * kd) * dt);
      if (!S.trail.length || Math.hypot(S.R.x - S.trail[S.trail.length - 1].x, S.R.y - S.trail[S.trail.length - 1].y) > 0.01)
        S.trail.push({ x: S.R.x, y: S.R.y });
      if (S.carrying) { const c = camXY(S.R); S.ball = { x: c.x + 0.05 * Math.cos(S.R.th), y: c.y + 0.05 * Math.sin(S.R.th) }; }
    }

    const wantsCamera = () => staged
      ? (['measure', 'remeasure', 'scan', 'arrived'].includes(S.state) && (S.phase === 'pickup' || S.phase === 'dropoff'))
      : (S.phase === 'pickup' || S.phase === 'dropoff');

    /* --- drawing ---------------------------------------------------------------------------- */
    const AW = 2.14, AH = 1.62;
    function tx(w, h) { const m = 26, s = Math.min((w - 2 * m) / AW, (h - 2 * m) / AH); return { s, ox: (w - AW * s) / 2, oy: (h - AH * s) / 2 }; }

    function robot(T, p, ghost) {
      const c = Math.cos(p.th), s = Math.sin(p.th), X = (a, b) => [T.ox + (p.x + a * c - b * s) * T.s, T.oy + (p.y + a * s + b * c) * T.s];
      const poly = (pts, fill) => { ctx.beginPath(); pts.forEach((q, i) => { const [a, b] = X(q[0], q[1]); i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.closePath(); if (fill) ctx.fill(); ctx.stroke(); };
      ctx.save();
      if (ghost) { ctx.setLineDash([3, 4]); ctx.globalAlpha = 0.45; }
      ctx.lineWidth = ghost ? 1 : 1.6; ctx.strokeStyle = g.PAL.ink; ctx.fillStyle = g.PAL.paper;
      poly([[-0.09, -0.08], [0.11, -0.08], [0.11, 0.08], [-0.09, 0.08]], !ghost);           // chassis
      if (!ghost) {
        ctx.fillStyle = g.PAL.ink;
        poly([[-0.05, -0.10], [0.01, -0.10], [0.01, -0.075], [-0.05, -0.075]], true);       // wheels
        poly([[-0.05, 0.075], [0.01, 0.075], [0.01, 0.10], [-0.05, 0.10]], true);
        ctx.fillStyle = g.PAL.acc; ctx.strokeStyle = g.PAL.acc;
        poly([[0.17, -0.022], [0.20, -0.022], [0.20, 0.022], [0.17, 0.022]], true);         // camera
        ctx.strokeStyle = g.PAL.ink; ctx.lineWidth = 2;                                      // arm
        const reach = 0.04 + 0.07 * S.arm;
        ctx.beginPath(); let q = X(-0.01, 0); ctx.moveTo(q[0], q[1]); q = X(0.03 + reach * 0.5, -0.03 * (1 - S.arm)); ctx.lineTo(q[0], q[1]);
        q = X(0.05 + reach, 0); ctx.lineTo(q[0], q[1]); ctx.stroke();
      }
      ctx.restore();
    }

    function tag(T, id, t, active) {
      const c = Math.cos(t.th), s = Math.sin(t.th), half = P.tag_side * 1.6;
      const a = [T.ox + (t.x - half * s) * T.s, T.oy + (t.y + half * c) * T.s];
      const b = [T.ox + (t.x + half * s) * T.s, T.oy + (t.y - half * c) * T.s];
      ctx.lineWidth = 4; ctx.strokeStyle = active ? g.PAL.acc : g.PAL.mute;
      ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.stroke();
      ctx.fillStyle = active ? g.PAL.acc : g.PAL.mute;
      ctx.font = '600 10px ui-monospace,monospace'; ctx.textAlign = 'center';
      ctx.fillText('ID ' + id, T.ox + (t.x + 0.17 * c) * T.s, T.oy + (t.y + 0.17 * s) * T.s + 3);
    }

    function draw() {
      const d = fitCanvas(cv), w = cv.width / d, h = cv.height / d;
      ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, w, h);
      const T = tx(w, h);
      ctx.save();
      ctx.beginPath(); ctx.rect(T.ox, T.oy, AW * T.s, AH * T.s); ctx.clip();
      ctx.fillStyle = g.PAL.dark ? '#15171b' : '#faf9f6'; ctx.fillRect(T.ox, T.oy, AW * T.s, AH * T.s);
      ctx.strokeStyle = g.PAL.dark ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.055)'; ctx.lineWidth = 1;
      for (let x = 0; x <= AW + 1e-6; x += 0.25) { ctx.beginPath(); ctx.moveTo(T.ox + x * T.s, T.oy); ctx.lineTo(T.ox + x * T.s, T.oy + AH * T.s); ctx.stroke(); }
      for (let y = 0; y <= AH + 1e-6; y += 0.25) { ctx.beginPath(); ctx.moveTo(T.ox, T.oy + y * T.s); ctx.lineTo(T.ox + AW * T.s, T.oy + y * T.s); ctx.stroke(); }

      const cam = camXY(S.R), on = wantsCamera();                                            // field of view
      ctx.save(); ctx.beginPath(); ctx.moveTo(T.ox + cam.x * T.s, T.oy + cam.y * T.s);
      ctx.arc(T.ox + cam.x * T.s, T.oy + cam.y * T.s, P.far_limit * T.s, S.R.th - P.fov, S.R.th + P.fov); ctx.closePath();
      ctx.fillStyle = on ? g.PAL.acc : g.PAL.mute; ctx.globalAlpha = on ? 0.13 : 0.05; ctx.fill();
      if (!on) { ctx.globalAlpha = 0.5; ctx.setLineDash([2, 5]); ctx.strokeStyle = g.PAL.mute; ctx.lineWidth = 1; ctx.stroke(); }
      ctx.restore();

      ctx.strokeStyle = g.PAL.trace; ctx.lineWidth = 1.4; ctx.globalAlpha = 0.55;             // path travelled
      ctx.beginPath(); S.trail.forEach((p, i) => { const a = T.ox + p.x * T.s, b = T.oy + p.y * T.s; i ? ctx.lineTo(a, b) : ctx.moveTo(a, b); }); ctx.stroke();
      ctx.globalAlpha = 1;

      tag(T, 4, TAGS[4], S.target_id === 4); tag(T, 5, TAGS[5], S.target_id === 5);

      S.fixes.forEach((f) => {                                                                 // where the robot thinks the tag is
        const a = T.ox + f.x * T.s, b = T.oy + f.y * T.s;
        ctx.globalAlpha = clamp(1 - (S.t - f.t) / 6, 0.12, 0.8); ctx.strokeStyle = g.PAL.trace; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(a - 5, b); ctx.lineTo(a + 5, b); ctx.moveTo(a, b - 5); ctx.lineTo(a, b + 5); ctx.stroke();
      });
      ctx.globalAlpha = 1;

      ctx.fillStyle = g.PAL.acc;                                                               // the ball
      ctx.beginPath(); ctx.arc(T.ox + S.ball.x * T.s, T.oy + S.ball.y * T.s, Math.max(3, 0.028 * T.s), 0, 7); ctx.fill();

      if (staged && wheelErr > 0.001) robot(T, S.O, true);                                     // what odometry believes
      robot(T, S.R, false);
      ctx.restore();
      ctx.strokeStyle = g.PAL.ink; ctx.lineWidth = 1; ctx.globalAlpha = 0.5;
      ctx.strokeRect(T.ox + 0.5, T.oy + 0.5, AW * T.s - 1, AH * T.s - 1); ctx.globalAlpha = 1;
    }

    /* --- the camera monitor the robot serves on :8080 ---------------------------------------- */
    function drawCam() {
      const d = fitCanvas(cvc), w = cvc.width / d, h = cvc.height / d;
      cc.setTransform(d, 0, 0, d, 0, 0); cc.clearRect(0, 0, w, h);
      const sc = w / P.imgW, iw = w, ih = h, ox = 0, oy = 0;    // the canvas is already the 4:3 frame
      cc.fillStyle = '#0e1013'; cc.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      cc.save(); cc.beginPath(); cc.rect(0, 0, w, h); cc.clip();

      cc.strokeStyle = '#8a9099'; cc.globalAlpha = .35; cc.lineWidth = 1;                    // lens axis
      cc.beginPath(); cc.moveTo(cx - 9, cy); cc.lineTo(cx + 9, cy); cc.moveTo(cx, cy - 9); cc.lineTo(cx, cy + 9); cc.stroke();
      cc.globalAlpha = 1;

      const T = TAGS[S.target_id], c = camXY(S.R);
      const dx = T.x - c.x, dy = T.y - c.y;
      const fwd = dx * Math.cos(S.R.th) + dy * Math.sin(S.R.th);                             // camera frame
      const lat = -dx * Math.sin(S.R.th) + dy * Math.cos(S.R.th);
      const facing = Math.abs(wrap(Math.atan2(-dy, -dx) - T.th)) < 1.15;
      const on = wantsCamera();
      if (fwd > 0.04 && facing) {
        const u = cx - P.f * (lat / fwd) * sc, v = cy - P.f * (P.tag_rise / fwd) * sc;
        const half = P.f * (P.tag_side / 2) / fwd * sc;
        const blur = (Math.abs(S.v) * 70 + Math.abs(S.w) * 26) * sc;                         // motion smear
        const seen = on && fwd >= P.near_limit && fwd <= P.far_limit && Math.abs(lat / fwd) < 0.42;
        const paper = '#d8d4c9';
        cc.save();
        if (blur > 0.4) cc.filter = 'blur(' + Math.min(7, blur).toFixed(1) + 'px)';
        cc.globalAlpha = on ? 1 : .75;
        cc.strokeStyle = seen ? g.PAL.acc : paper; cc.lineWidth = seen ? 2.5 : 1.6;
        cc.strokeRect(u - half, v - half, half * 2, half * 2);
        cc.fillStyle = seen ? g.PAL.acc : paper; cc.globalAlpha = (on ? .3 : .2);
        cc.fillRect(u - half * .55, v - half * .55, half * .5, half * .5);
        cc.fillRect(u + half * .05, v + half * .05, half * .5, half * .5);
        cc.restore();
        if (seen) {
          cc.fillStyle = g.PAL.acc; cc.font = '600 10px ui-monospace,monospace'; cc.textAlign = 'center';
          cc.fillText('ID ' + S.target_id + '  ' + (fwd * 100).toFixed(0) + ' cm', u, v - half - 6);
        }
      }
      cc.restore();
      cc.font = '10px ui-monospace,monospace'; cc.textAlign = 'left';
      cc.fillStyle = on ? '#9aa2ac' : g.PAL.acc;
      cc.fillText(on ? S.mode : 'DETECTION PAUSED — wheels turning', ox + 8, oy + ih - 9);
    }

    /* --- panel ------------------------------------------------------------------------------ */
    function panel() {
      const T = TAGS[S.target_id], c = camXY(S.R);
      const truth = Math.hypot(T.x - c.x, T.y - c.y) * 100;              // where the camera really is
      const dist = S.tag ? (camToTag() * 100).toFixed(1) + ' cm' : '—';  // where it believes it is
      const off = S.tag ? Math.abs(truth - camToTag() * 100) : 0;
      $('#dk-kv').innerHTML = `
        <div><span>mode</span><b>${S.mode}</b></div><div><span>phase</span><b>${S.phase}</b></div>
        <div><span>believes it is</span><b>${dist}</b></div><div><span>actually is</span><b>${truth.toFixed(1)} cm</b></div>
        <div><span>off by</span><b>${off.toFixed(1)} cm</b></div><div><span>sightings held</span><b>${S.samples.length} / ${P.measure_frames}</b></div>`;
    }

    /* --- loop -------------------------------------------------------------------------------- */
    let raf = 0, last = performance.now(), acc = 0;
    const dt = 1 / P.rate;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      acc += Math.min(0.25, (now - last) / 1000) * (running ? speed : 0); last = now;
      let guard = 0;
      while (acc >= dt && guard++ < 40) { acc -= dt; S.t += dt; route(dt); integrate(dt); }
      draw(); drawCam(); panel();
    }

    /* --- controls ---------------------------------------------------------------------------- */
    $('#dk-run').onclick = (e) => { running = !running; e.target.textContent = running ? 'pause' : 'play'; };
    $('#dk-reset').onclick = () => { reset(); running = true; $('#dk-run').textContent = 'pause'; };
    $('#dk-mode').onclick = (e) => { staged = !staged; e.target.textContent = 'approach: ' + (staged ? 'STAGED' : 'CONTINUOUS'); reset(); };
    $('#dk-err').oninput = (e) => { wheelErr = +e.target.value / 100; };
    $('#dk-spd').oninput = (e) => { speed = +e.target.value; };

    reset(); raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }
  g.Labs.dunk = { mount };
})(window);
