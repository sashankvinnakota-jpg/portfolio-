/* main.js -- project cards, hash routing, lab lifecycle. */
(function () {
  'use strict';
  const GH = 'https://github.com/sashankvinnakota-jpg/';
  const PROJECTS = [
    { id: 'hub', n: '01', title: 'ESP32 Smart Hub', sub: 'ESP32-S3 · BLE · I²S · TFT', repo: 'esp32-smart-hub',
      blurb: 'A desk hub that pairs with a laptop over Bluetooth LE. Five buttons, a 320×240 display, a microphone, a speaker, an alarm, and a Claude assistant.',
      tags: ['ESP32-S3', 'BLE bonding', 'ILI9341', 'I²S', 'Python backend'],
      badge: 'The firmware logic (pages, menus, buttons, alarm, store, pairing) is ported from the C++. The radio, the glass and the laptop backend are simulated.' },
    { id: 'wearable', n: '02', title: 'Wearable Health Monitor', sub: 'ESP32 · IMU · PPG · OLED', repo: 'wearable-health-monitor',
      blurb: 'Wrist-worn monitor: MPU-6050 motion, MAX30102 heart-rate/SpO₂ optics, an analog pulse sensor and an OLED, on two FreeRTOS tasks and register-level drivers.',
      tags: ['FreeRTOS', 'I²C', 'MPU-6050', 'MAX30102', 'bring-up'],
      badge: 'Sensors are simulated, modelled on the firmware\'s tasks, buffers and OLED screens. Like the repo, it is at bring-up: no heart-rate algorithm is faked.' },
    { id: 'pace', n: '03', title: 'Pacemaker Pulse Detection', sub: 'Raspberry Pi Pico · DSP', repo: 'pico-pacemaker-pulse-detection',
      blurb: 'Detects pacemaker spikes in ECG on a Pico with a modified Pan–Tompkins chain tuned for very fast pulses, tested on MIT-BIH records.',
      tags: ['RP2040', 'DSP', 'Pan–Tompkins', 'C', 'ECG'],
      badge: 'The filter chain, constants and adaptive threshold are ported from Final_Project.c and run live. The ECG is synthetic so you can change it.' },
    { id: 'camera', n: '04', title: 'Camera Playground', sub: 'XIAO ESP32-S3 · OpenCV', repo: 'esp32-camera-vision',
      blurb: 'Streams camera frames over USB and turns pixels into centimetres with ArUco markers and a calibrated pinhole model.',
      tags: ['ESP32-S3', 'OpenCV', 'ArUco', 'calibration', 'Python'],
      badge: 'The pinhole maths is simulated in the browser. The real pipeline uses OpenCV (solvePnP) on frames streamed from the board.' },
    { id: 'cipher', n: '05', title: 'PSoC Cipher Game', sub: 'PSoC 6 · FreeRTOS · UART', repo: 'psoc-freertos-cipher-game',
      blurb: 'Two boards, one UART link, a custom packet protocol and a code-cracking game, built on a task-per-peripheral FreeRTOS design.',
      tags: ['PSoC 6', 'FreeRTOS', 'UART IPC', 'ModusToolbox'],
      badge: 'Packet framing, commands, payloads and checksum are the real ones. The handshake order is simplified and board B is a browser AI.' },
    { id: 'bcg', n: '06', title: 'ECG + BCG Monitor', sub: 'Raspberry Pi Pico 2 · analog front end', repo: 'ecg-bcg-monitor',
      blurb: 'Heart and breathing measured two ways at once: a 4-layer ECG board, and a piezo sensor under the body picking up the recoil of each heartbeat.',
      tags: ['Pico 2', 'TLV271 front end', 'Altium 4-layer', 'KiCad', 'Python / SciPy'],
      badge: 'Every figure below is measured, not simulated. The two charts come from 90 s of data/T16_ecg.csv — a real simultaneous ECG and BCG recording — analysed with the bands and detectors in pc/analyze.py. The board, the schematic and the scope captures are from the repository.' },
    { id: 'dunk', n: '07', title: 'LeRobot James', sub: 'ROS 2 Jazzy · Raspberry Pi · OpenCV · 7-DOF xArm', repo: 'dunking-robot-',
      team: 'Four-person final project, ME 439',
      blurb: 'A robot that plays basketball. It finds a ball on its stand by an ArUco tag, picks it up with a 7-DOF arm, hunts for the hoop, drives over, dunks, and then dances.',
      tags: ['ROS 2', 'OpenCV ArUco', 'Raspberry Pi', 'xArm 1S', 'odometry', 'state machines'],
      badge: 'A four-person team project, built for ME 439. The staged approach, its thresholds and the tag-4-to-tag-5 route are ported from the project\'s aruco_follower.py and aruco_route.py and run live here, mode strings included. The camera, the wheels and the arm are simulated; odometry drift on the blind legs is modelled, which is what the re-measure stop is for.' },
  ];
  const $ = (s) => document.querySelector(s);
  const FIGCAP = { bcg: 'The analog front end, v3.3 · hover any part' };
  const FIELD = { hub: 'Embedded systems', wearable: 'Biomedical · embedded', pace: 'Biomedical signal processing',
    camera: 'Computer vision', cipher: 'Real-time systems', bcg: 'Biomedical instrumentation',
    dunk: 'Robotics · controls' };
  const shorten = { hub: 'Desk display that pairs with a laptop over BLE with bonded, encrypted reconnection: buttons, alarm, media, stocks and a Claude assistant.',
    wearable: 'ESP32 wearable with an IMU, PPG sensor and OLED. Register-level drivers and FreeRTOS tasks share one I²C bus.',
    pace: 'Real-time pacemaker spike detector on a Raspberry Pi Pico at 200 Hz: 97% sensitivity and 99% precision across five MIT-BIH records.',
    camera: 'Turns camera pixels into centimetres with ArUco markers and a calibrated pinhole model. About 0.5 cm accuracy at 40–55 cm on synthetic data.',
    bcg: 'Heart and breathing read two ways at once on a Pico 2 — a 4-layer ECG board, and a piezo under the body sensing the recoil of each beat.',
    cipher: 'Two PSoC boards on one UART link, a custom packet protocol and a code-cracking game.',
    dunk: 'A ROS 2 robot that finds a tagged ball, picks it up with an arm, carries it to the hoop and dunks it. Team project.' };
  const ART = {"dunk": "<svg viewBox=\"0 0 120 70\"><rect x=\"6\" y=\"34\" width=\"36\" height=\"20\" rx=\"3\"/><rect x=\"10\" y=\"54\" width=\"9\" height=\"6\" rx=\"1.5\"/><rect x=\"29\" y=\"54\" width=\"9\" height=\"6\" rx=\"1.5\"/><path d=\"M16 34L21 17L36 13\"/><path class=\"th\" d=\"M36 10v6M39 12l-3 1 3 1\"/><rect x=\"42\" y=\"39\" width=\"6\" height=\"7\" class=\"a\"/><path class=\"th\" d=\"M48 42L84 16M48 42L84 36\"/><rect x=\"84\" y=\"10\" width=\"18\" height=\"18\"/><path class=\"th\" d=\"M88 14h4v4h-4zM94 20h4v4h-4z\"/><circle cx=\"90\" cy=\"40\" r=\"4\" class=\"a\"/><rect x=\"100\" y=\"46\" width=\"14\" height=\"14\" class=\"a\"/></svg>", "bcg": "<svg viewBox=\"0 0 120 70\"><path d=\"M6 20h26v10H6z\"/><path d=\"M32 25h30\"/><rect x=\"60\" y=\"21\" width=\"7\" height=\"8\"/><path class=\"th\" d=\"M19 30v6M19 36h-6M19 36h6\"/><path class=\"a\" d=\"M6 56l14 0 4-12 5 24 5-18 4 6h12\"/><path d=\"M74 44h42M74 52h42\" class=\"th\"/><path d=\"M70 14h46v46H70z\"/><rect x=\"78\" y=\"22\" width=\"12\" height=\"10\"/><circle cx=\"100\" cy=\"27\" r=\"3\" class=\"a\"/><path class=\"th\" d=\"M78 38h30M78 42h22\"/></svg>", "hub": "<svg viewBox=\"0 0 120 70\"><path d=\"M14 54 L106 54 L106 62 L14 62Z\"/><path d=\"M26 54 L34 14 L86 14 L94 54\"/><rect x=\"40\" y=\"20\" width=\"40\" height=\"26\" class=\"a\"/><path class=\"th\" d=\"M44 25h22M44 30h30M44 35h18\"/><circle cx=\"34\" cy=\"58\" r=\"1.6\"/><circle cx=\"46\" cy=\"58\" r=\"1.6\"/><circle cx=\"58\" cy=\"58\" r=\"1.6\"/><circle cx=\"70\" cy=\"58\" r=\"1.6\"/><circle cx=\"82\" cy=\"58\" r=\"1.6\" class=\"a\"/></svg>", "wearable": "<svg viewBox=\"0 0 120 70\"><path d=\"M44 4h32l3 16H41Z\"/><path d=\"M41 50h38l-3 16H44Z\"/><rect x=\"38\" y=\"20\" width=\"44\" height=\"30\" rx=\"8\"/><rect x=\"45\" y=\"26\" width=\"30\" height=\"18\" rx=\"3\" class=\"a\"/><path class=\"th\" d=\"M48 36l5-5 4 8 4-6 5 3\"/><path class=\"th\" d=\"M82 30h4v10h-4\"/></svg>", "pace": "<svg viewBox=\"0 0 120 70\"><rect x=\"30\" y=\"10\" width=\"60\" height=\"50\" rx=\"3\"/><rect x=\"48\" y=\"24\" width=\"24\" height=\"22\"/><path class=\"th\" d=\"M30 20h-8M30 30h-8M30 40h-8M30 50h-8M90 20h8M90 30h8M90 40h8M90 50h8\"/><path class=\"a\" d=\"M8 66l10-0 4-10 4 18 4-14 6 6h10\"/><circle cx=\"84\" cy=\"16\" r=\"2\" class=\"a\"/></svg>", "camera": "<svg viewBox=\"0 0 120 70\"><rect x=\"8\" y=\"22\" width=\"26\" height=\"26\" rx=\"3\"/><circle cx=\"21\" cy=\"35\" r=\"7\"/><circle cx=\"21\" cy=\"35\" r=\"3\" class=\"a\"/><path class=\"th\" d=\"M34 28L100 8M34 42L100 62M100 8v54\"/><rect x=\"82\" y=\"26\" width=\"14\" height=\"14\" class=\"a\"/><path class=\"th\" d=\"M85 29h3v3h-3zM90 34h3v3h-3z\"/></svg>", "cipher": "<svg viewBox=\"0 0 120 70\"><rect x=\"6\" y=\"14\" width=\"34\" height=\"42\" rx=\"4\"/><rect x=\"80\" y=\"14\" width=\"34\" height=\"42\" rx=\"4\"/><rect x=\"12\" y=\"20\" width=\"22\" height=\"12\"/><rect x=\"86\" y=\"20\" width=\"22\" height=\"12\"/><path class=\"a\" d=\"M40 40h40\"/><circle cx=\"60\" cy=\"40\" r=\"2.5\" class=\"a\"/><circle cx=\"14\" cy=\"44\" r=\"2\"/><circle cx=\"22\" cy=\"44\" r=\"2\"/><circle cx=\"30\" cy=\"44\" r=\"2\"/><circle cx=\"88\" cy=\"44\" r=\"2\"/><circle cx=\"96\" cy=\"44\" r=\"2\"/><circle cx=\"104\" cy=\"44\" r=\"2\"/></svg>"};


  // ---- extra figures per project ---------------------------------------------------------
  const FIGURES = {
    bcg: [
      ['img/fig/bcg-board.jpg', 'The breadboard the drawing above was traced from. Three TLV271s in 8-pin DIP, one per stage; the cream box marked 1K63 is the 1 µF film coupling capacitor, and the small blue ones are the ceramics in the filter. Every measurement on this page was taken off this board.'],
      ['img/fig/bcg-beats.jpg', 'Every beat in the 90-second window, cut out and laid on top of its own R-peak — 91 of them. The ECG traces fall on each other, which is the control. The BCG traces are a mess one at a time, but averaged they produce a clear bump inside the shaded window, which is the whole argument that the circuit is seeing the heartbeat and not noise. The dashed line is the measured median, 264 ms.', 'img/fig/bcg-beats-dark.jpg'],
      ['img/fig/bcg-hr.jpg', 'Heart rate read from the BCG alone against the ECG as reference. The band is ±5 bpm. Where the red line sits inside it the piezo is giving a usable rate; where it leaves, it is counting the wrong things. That is the accuracy problem in one picture.', 'img/fig/bcg-hr-dark.jpg'],
      ['img/fig/ecg-board.jpg', 'The ECG board as fabricated — top layer in the Gerber viewer. Instrumentation-amplifier front end on the left, the Pico header down the right, the digital potentiometer and DAC bottom centre. 4 layers, built by JLCPCB.'],
      ['img/fig/ecg-board-real.jpg', 'The same board populated, with a Pico 2 on the header and the electrode cable in the jack at the right. The test points up the left edge — AGND, A3V3, A2V5, INST, BAND, LEVL, DAC — are how each stage was probed. Rg1, along the bottom edge, is a through-hole resistor fitted by hand across its footprint.'],
      ['img/fig/bcg-frontend.jpg', 'The BCG front end, v3.3. Three TLV271 stages on ±3.3 V: a bootstrapped buffer at about 332 MΩ, a 0.072–15.4 Hz pre-filter, then ×114 and an inverting ×2.1 that also shifts the output to 1.35 V for the ADC. The pencilled-in numbers are what the stages actually measured, not what they were designed for.'],
      ['img/fig/bcg-stage-gains.jpg', 'Checking the gain stage by stage with a 2 Hz sine in. Left: 7.27 mV RMS into stage 1, 711 mV out of stage 2 — ×98 against a designed ×114. Right: the output stage at 319.8 mV RMS sitting on the 1.45 V bias, ×4.5 over the pair.'],
    ]
  };

  // ---- status + long-form write-ups ---------------------------------------------------
  const STATUS = { wearable: 'In progress', camera: 'In progress' };

  const STORY = {
    dunk: [
      ["The task", "LeRobot James is a robot that plays basketball, built as the ME 439 final project. It finds a ball sitting on a stand marked with ArUco tag 4, drives to it and picks it up with a 7-DOF xArm. Then it hunts for tag 5 on the hoop's base, drives over, dunks the ball, and finishes with a dance. It runs on a Raspberry Pi under ROS 2 Jazzy, with a webcam for the tags and wheel encoders for odometry. All six goals set for it were met on the day."],
      ["It started as a colour problem", "The first version did not use tags at all. It tracked the ball directly by colour, and a red ball against the wall of that room simply would not separate from the background. Switching to a blue ball fixed the detection. It did not fix the actual problem: the robot still could not stop where the arm could reach. That is the lesson I kept — seeing the ball was never the hard part. Knowing how far away it was, was. An ArUco tag of known printed size gives a distance and an orientation, not just a direction, and that is what put the arm in range."],
      ["Why it stops to look", "The obvious way to use that is to keep the tag in frame and steer toward it the whole way. I started there, and it is the part I ended up rewriting. A moving camera gives a blurred tag, and a blurred tag gives a confidently wrong distance. So the robot alternates instead: it stops, takes a fix from five frames that agree, then drives blind on odometry to a point it has already chosen. Detection is off entirely while the wheels turn. None of the numbers were picked on paper. It stages at 25 cm because at 20 cm the camera clipped the top of the tag, which sits above the lens axis. Turns are capped at 0.5 rad/s because at 1.0 the image smeared enough to lose the tag mid-turn. And the last stretch has to be blind, because a 6.1 cm tag stops resolving at about 9 cm and the robot has to finish closer than that."],
      ["What is still broken", "A separate guard node watches the wheels and latches the motors off if either one overspeeds or turns the wrong way, independent of what the follower thinks it is doing, and every run is recorded to a ros2 bag. Even so, the program would sometimes crash mid-run and leave the robot stopped. I traced it as far as the wheel encoders and never got further, and it happened during the demonstration. Writing that down is more useful than pretending the thing ran clean. The next round would scan three stands to find which one holds the ball, use the camera to adjust the grasp instead of replaying taught poses, and actually check whether the ball was picked up rather than assuming it."]
    ],
    hub: [
      ["Where it started", "This started as one narrow goal: run a script on my laptop, have it connect to an ESP32, and get bytes moving both ways without corruption. No auto-discovery, no reconnection, none of the rest. Everything else on the hub grew out of that link once it was solid."],
      ["Layering the protocol", "The decision I'm happiest with was separating the application protocol from the transport before there was a second transport to be separate from. Application logic sits on a framing layer, and the framing layer sits on BLE. When I added the audio path later, it bolted straight on without touching the framer."],
      ["Getting the assumptions right", "I also spent a day writing down why my first instincts were wrong, before writing any code. I had assumed the ESP32 would scan for the laptop, that I could identify the laptop by its MAC address, and that I'd need RSSI filtering to judge proximity. All three were wrong: the laptop has to do the scanning, Windows hands out a rotating random address, and BLE range is already the proximity filter — if it's connected, it's near. That day on paper saved me several evenings of dead ends."],
      ["Pairing, and the port to WROOM-32", "Pairing ended up being a physical button and BLE bonding rather than the key-exchange scheme I'd first sketched. Simpler, and the button makes the trust decision obvious to whoever is using it. I later ported the whole thing to a plain ESP32-WROOM-32, which has no PSRAM, so the wake word became a push-to-talk button and the voice clips got shorter."]
    ],
    wearable: [
      ["The device", "A wrist-worn monitor built around an ESP32: an MPU-6050 for motion, a MAX30102 for heart rate and SpO2, an analog pulse sensor as a second reference, and a small OLED for status. All three I2C devices share one bus."],
      ["Where it stands", "I want to be straight about where this one is: it's at hardware bring-up. The drivers, the FreeRTOS task scaffolding and the app state machine are working, but the algorithms that turn those signals into a heart rate, an SpO2 figure or a detected fall are not written yet. I'd rather say that than show numbers I haven't earned."],
      ["What bring-up taught me", "The most useful thing I've learned so far came from a part refusing to identify itself. The MPU-6050 on my board answers WHO_AM_I with 0x70 instead of the value the datasheet led me to expect, so my driver rejected a chip that was working fine. The breakout also ships with its own 4.7 kΩ pull-ups, which is easy to miss and easy to make worse by adding more."]
    ],
    pace: [
      ["The problem", "A pacemaker leaves a very fast, very narrow spike in an ECG. This runs on a Raspberry Pi Pico and tries to catch every one of them in real time, at 200 Hz, without firing on the heartbeat itself."],
      ["The detection chain", "The pipeline is a modified Pan–Tompkins: high-pass filter, derivative, squaring, a moving-window integrator, then an adaptive threshold. Pan–Tompkins was built to find QRS complexes, so most of the work was retuning it in the opposite direction — toward something much shorter and sharper than a heartbeat."],
      ["Testing and results", "I tested it against records 102, 104, 107, 113 and 217 from the MIT-BIH Arrhythmia Database, and it came out at 97% sensitivity and 99% precision. A GPIO pin goes high on every detection, and a second pin gives me a timing flag I can put on the scope to measure how long the processing actually takes."]
    ],
    camera: [
      ["The goal", "This is the one I'm still working on. The idea is small and specific: turn what the camera sees into centimetres, and be able to prove the number is right."],
      ["The pipeline", "A XIAO ESP32S3 Sense streams JPEG frames to my laptop over the USB cable — no Wi-Fi — and Python with OpenCV does the vision. Print a ChArUco board, calibrate, and then ArUco markers give you X, Y and Z in centimetres, plus where one marker sits relative to another."],
      ["Results so far", "So far I've checked it against computer-generated images where I already know the right answer: positions came within about 0.5 cm at 40 to 55 cm, marker-to-marker within about 0.6 cm, and the calibration recovered a known focal length to within 0.1%. Synthetic images are the easy case. What's left is measuring how much worse a real camera, a real print and a real tape measure make it — which is exactly the part I'm doing now."]
    ],
    bcg: [
      ["Two ways of seeing the same heartbeat", "An ECG measures the electrical command to contract. Ballistocardiography measures what the body does about it: each time the heart ejects blood, the whole body recoils a little, and a piezo sensor under you can feel it. I wanted both at once, on the same Pico 2, sampled in the same instant, so that one could be used to check the other."],
      ["The hard part is the front end", "The recoil signal is tiny and very slow, which makes it awkward twice over. A piezo behaves like a capacitor, so anything less than an enormous input impedance quietly drains the low-frequency content before you ever see it. I ended up with a bootstrapped buffer that gets the input resistance up around 332 megohms, then a pre-filter from 0.072 to 15.4 Hz, then the gain in two stages for a total of about 210. The capacitors in that pre-filter have to be film, not electrolytic, because at 0.07 Hz an electrolytic's leakage is the signal."],
      ["The ECG board", "A 4-layer board I laid out in Altium: instrumentation-amplifier front end, an SPI digital potentiometer so gain can be changed in firmware, an I2C DAC, and a charge pump to make the negative rail. The Gerbers in the repo are the package that went to JLCPCB."],
      ["What the measurements say", "This is where it gets interesting, and not in a flattering way. Stack 91 beats on top of their own R-peaks and the BCG produces a clear bump a median of 264 milliseconds later, which matches the literature and tells me the circuit really is seeing the heartbeat. But reading a reliable heart rate from the BCG alone is much harder: beat detection sits near 55% sensitivity, and in the 177-second recording only 7 of 34 ten-second windows produced a usable rate at all. The second chart shows exactly where it holds and where it gives up."],
      ["Why I am not hiding that", "The honest summary is that the hardware works and the signal is real, while the accuracy is not yet good enough to be useful. A single global threshold cannot cope with how much the amplitude drifts as a person settles, which is the main reason so many windows fail. Mattress type and sensor placement are the next things to test, and the data README lists every recording I threw away and what went wrong with it."],
    ],
    cipher: [
      ["The game", "Two boards, one wire between them, and a game of Mastermind. Each player picks a secret four-digit cipher using digits 0 to 7, then they take turns guessing, and each guess comes back with how many digits were exactly right and how many were right but in the wrong place."],
      ["The protocol", "The game is the excuse; the protocol is the actual project. Every message is a packet I defined myself: a start byte, a command, a sequence number, a payload and a checksum. Two boards that both want to go first have to settle it, so each sends a random token and the higher one wins, and they retry if they tie. The per-guess feedback is packed into a single byte, two bits for each of the four positions."],
      ["Firmware architecture", "Inside each board, every peripheral gets its own FreeRTOS task — UART receive and transmit, the LCD, buttons, joystick, capacitive touch, the IMU, the buzzer, EEPROM — and they're synchronised with event groups. Splitting it that way meant a slow display update couldn't make the board miss a packet."]
    ]
  };

  // ---- bench photographs -------------------------------------------------------------
  const SHOTS = [
    ['testboard-green-led',  'Rails up — the good-voltage LED goes green while the probes stay on.'],
    ['probing-testboard',    'Probing the regulator input on the test board.'],
    ['analog-proc-rev74',    'Analog processing board, Rev 7.4, sitting on the test fixture.'],
    ['theremin-hand-play',   'Hand near the pitch antenna. The counter follows it: 394.809 kHz.'],
    ['theremin-antenna',     'Copper antenna on a hinged stand, counter reading 447.550 kHz.'],
    ['theremin-stack',       'The board stack driving the speaker, 454.594 kHz on the counter.'],
    ['lt2940-in-hand',       'LT2940 monitor board, Rev 7.4 — about the size of a thumb.'],
    ['psu-test-board',       'Power supply test board, Rev 7.'],
    ['breadboard-filter',    'Op-amp stage on the breadboard, resistor strips taped to the sheet behind.'],
    ['led-board',            'An RGB ring chasing under my finger. My name is in the silkscreen on this one.', 'vid'],
    ['tft-tiles-lit',        'TFT driving a numbered tile grid over the parallel bus.'],
    ['tft-tiles-dark',       'The same grid with the backlight off the glass.'],
    ['ecg-scope-paced',      'ECG capture: 997.17 mHz, 105 mVpp, with a second channel above it.'],
    ['ecg-scope-digital',    'ECG on channel 1 with two digital channels running alongside.'],
    ['ecg-3ch',              'Three channels on the same beat, 1.9910 Hz.'],
    ['ecg-noisy-spikes',     'A noisier capture — 1.33 Vpp, 320 mV amplitude.'],
    ['ecg-peak-detection',   'Working through peak detection with the scope stopped on a window.'],
    ['scope-fft-ecg',        'FFT across the trace, 100 Hz centre, 200 Hz span.'],
    ['scope-fft-lab',        'Same measurement, wider shot of the bench.'],
    ['scope-fft-bench',      'Cursor parked on 15 Hz, −35.06 dBV.'],
    ['scope-square-1',       'Four channels at 5 V/div, 500 µs/div.'],
    ['scope-square-2',       'The same capture, trigger moved.'],
    ['scope-sine-100hz',     '99.96 Hz sine, 8.2 Vpp.'],
    ['scope-wavegen',        'Built-in generator driving 10 Hz at 1 Vpp.'],
    ['digital-bus-1',        'Digital bus caught on autoscale.'],
    ['digital-bus-2',        'Closer on the same bus.'],
  ];

  // ---- work list ---------------------------------------------------------------------
  $('#work-list').innerHTML = PROJECTS.map((p) => `
    <a class="wk" href="#${p.id}">
      <span class="wk-n">${p.n}</span>
      <span class="wk-art">${ART[p.id].replace('<svg ', '<svg class="row-svg" aria-hidden="true" ')}</span>
      <span class="wk-main"><b>${p.title}${STATUS[p.id] ? '<em class="chip">' + STATUS[p.id] + '</em>' : ''}</b><i>${p.sub}</i>
        <span class="wk-desc">${shorten[p.id]}</span></span>
      <span class="wk-go">Open ↗</span>
    </a>`).join('');

  // ---- links, experience, education, stack, contact (data.js) -------------------------
  const D = window.SITE || { links: [], experience: [], education: [], stack: [] };
  const ext = (h) => /^https?:/.test(h) ? ' target="_blank" rel="noopener"' : '';
  $('#links').innerHTML = D.links.map((l) => `<li><a href="${l.href}"${ext(l.href)}>${l.label}&nbsp;↗</a></li>`).join('');
  const tl = (list) => list.map((e) => `
    <li class="tl-item${e.todo ? ' todo' : ''}">
      <span class="tl-when">${e.when || ''}</span>
      <div class="tl-body"><b>${e.role}</b><span class="tl-org">${e.org}${e.where ? ' · ' + e.where : ''}</span>
        ${(e.points || []).length ? '<ul>' + e.points.map((x) => '<li>' + x + '</li>').join('') + '</ul>' : ''}</div>
    </li>`).join('');
  $('#exp-list').innerHTML = tl(D.experience);
  $('#edu-list').innerHTML = tl(D.education);
  $('#stack-list').innerHTML = D.stack.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');
  $('#contact-list').innerHTML = [
    ['Email', '<a href="mailto:sashankvinnakota@gmail.com">sashankvinnakota@gmail.com</a>'],
    ['LinkedIn', '<a href="https://www.linkedin.com/in/sashank-vinnakota" target="_blank" rel="noopener">sashank-vinnakota ↗</a>'],
    ['GitHub', '<a href="https://github.com/sashankvinnakota-jpg" target="_blank" rel="noopener">sashankvinnakota-jpg ↗</a>'],
  ].map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('');

  const esc = (s) => s.replace(/"/g, '&quot;');
  $('#sheet').innerHTML = SHOTS.map(([f, cap, kind], i) => `
    <figure class="cell${kind === 'vid' ? ' is-vid' : ''}" data-i="${i}">
      ${kind === 'vid'
        ? `<video src="img/vid/${f}.mp4" poster="img/vid/${f}.jpg" muted loop playsinline autoplay preload="metadata" aria-label="${esc(cap)}"></video><span class="vid-tag">CLIP</span>`
        : `<img src="img/thumb/${f}.jpg" alt="${esc(cap)}" loading="lazy" decoding="async">`}
      <figcaption>${cap}</figcaption>
    </figure>`).join('');

  // ---- lightbox ----------------------------------------------------------------------
  const lb = $('#lb'), lbImg = $('#lb-img'), lbVid = $('#lb-vid'), lbCap = $('#lb-cap'), lbN = $('#lb-n');
  let li = -1;
  function openShot(i) {
    li = (i + SHOTS.length) % SHOTS.length;
    const [f, cap, kind] = SHOTS[li];
    if (kind === 'vid') {
      lbImg.removeAttribute('src'); lbImg.hidden = true;
      lbVid.hidden = false; lbVid.src = 'img/vid/' + f + '.mp4'; lbVid.poster = 'img/vid/' + f + '.jpg';
      lbVid.play().catch(() => {});
    } else {
      lbVid.pause(); lbVid.removeAttribute('src'); lbVid.hidden = true;
      lbImg.hidden = false; lbImg.src = 'img/full/' + f + '.jpg'; lbImg.alt = cap;
    }
    lbCap.textContent = cap;
    lbN.textContent = String(li + 1).padStart(2, '0') + ' / ' + SHOTS.length;
    lb.classList.add('on'); document.body.classList.add('locked');
  }
  function closeShot() { lb.classList.remove('on'); lb.classList.remove('single'); document.body.classList.remove('locked');
    lbImg.removeAttribute('src'); lbVid.pause(); lbVid.removeAttribute('src'); li = -1; }
  $('#sheet').addEventListener('click', (e) => { const c = e.target.closest('.cell'); if (c) openShot(+c.dataset.i); });
  document.addEventListener('click', (e) => {
    const f = e.target.closest('.fig-open'); if (!f) return;
    e.preventDefault(); li = -1;
    lbVid.pause(); lbVid.removeAttribute('src'); lbVid.hidden = true;
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    lbImg.hidden = false; lbImg.src = (dark && f.dataset.dark) ? f.dataset.dark : f.dataset.src; lbImg.alt = f.dataset.cap;
    lbCap.textContent = f.dataset.cap; lbN.textContent = 'FIGURE';
    lb.classList.add('on'); lb.classList.add('single'); document.body.classList.add('locked');
  });
  $('#lb-close').onclick = closeShot;
  $('#lb-prev').onclick = (e) => { e.stopPropagation(); openShot(li - 1); };
  $('#lb-next').onclick = (e) => { e.stopPropagation(); openShot(li + 1); };
  lb.addEventListener('click', (e) => { if (e.target === lb || e.target.id === 'lb-stage') closeShot(); });
  document.addEventListener('keydown', (e) => {
    if (!lb.classList.contains('on')) return;
    if (e.key === 'Escape') return closeShot();
    if (li < 0) return;                       // a single figure: no previous or next
    if (e.key === 'ArrowLeft') openShot(li - 1);
    else if (e.key === 'ArrowRight') openShot(li + 1);
  });

  // ---- reveal on scroll ---------------------------------------------------------------
  if (window.IntersectionObserver) {
    const io = new IntersectionObserver((en) => en.forEach((x) => { if (x.isIntersecting) { x.target.classList.add('seen'); io.unobserve(x.target); } }), { rootMargin: '0px 0px -8% 0px' });
    document.querySelectorAll('.wk, .cell, .rise').forEach((n) => io.observe(n));
  } else document.querySelectorAll('.wk, .cell, .rise').forEach((n) => n.classList.add('seen'));

  // ---- light / dark ---------------------------------------------------------------------
  const KEY = 'sv-theme';
  function setTheme(t, remount) {
    document.documentElement.setAttribute('data-theme', t);
    try { localStorage.setItem(KEY, t); } catch (e) {}
    const tc = document.getElementById('tc');
    if (tc) tc.setAttribute('content', t === 'dark' ? '#161714' : '#f5f3ed');
    if (window.refreshPAL) window.refreshPAL();
    if (remount && current) { const id = current; const sy = scrollY; closeLab(true); current = null; openLab(id); scrollY = sy; }
  }
  function toggleTheme() {
    setTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true);
  }
  ['tog', 'tog2'].forEach((id) => { const b = document.getElementById(id); if (b) b.onclick = toggleTheme; });
  // follow the system only while the visitor has not chosen for themselves
  try {
    if (!localStorage.getItem(KEY) && window.matchMedia) {
      matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
        document.documentElement.setAttribute('data-theme', e.matches ? 'dark' : 'light');
        if (window.refreshPAL) window.refreshPAL();
        if (current) { const id = current; closeLab(true); current = null; openLab(id); }
      });
    }
  } catch (e) {}
  if (window.refreshPAL) window.refreshPAL();

  // ---- labs ----------------------------------------------------------------------------
  const body = document.body;
  let cleanup = null, current = null, scrollY = 0;
  function openLab(id) {
    const p = PROJECTS.find((x) => x.id === id); if (!p) return closeLab();
    if (current === id) return;
    if (!current) scrollY = window.scrollY;
    closeLab(true); current = id; closeShot(); body.classList.add('in-lab');
    const story = STORY[id] || [], i = PROJECTS.indexOf(p);
    $('#lab-name').textContent = p.title;
    $('#lab-crumb').textContent = 'Project ' + p.n + ' / ' + PROJECTS.length;
    $('#lab-eyebrow').textContent = 'Project / ' + p.n + ' — ' + FIELD[id];
    $('#lab-desc').textContent = shorten[id];
    $('#lab-status').innerHTML = STATUS[id] ? '<em class="chip">' + STATUS[id] + '</em>' : '';
    $('#lab-spec').innerHTML = [['Platform', p.sub], ['Stack', p.tags.join(' · ')]]
      .concat(p.team ? [['Team', p.team]] : []).concat([
      ['Status', STATUS[id] || 'Working'], ['Source', `<a href="${GH + p.repo}" target="_blank" rel="noopener">${p.repo} ↗</a>`]])
      .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    const hasLab = !!window.Labs[id];
    document.getElementById('fig-1').hidden = !hasLab;
    const fc = document.querySelector('#fig-1 figcaption');
    if (fc) fc.innerHTML = '<span>Fig. 1</span>' + (FIGCAP[id] || 'Interactive model · drag to orbit, scroll to zoom');
    $('#lab-launch').hidden = !hasLab;
    $('#lab-launch').textContent = (FIGCAP[id] ? 'Open the circuit ↓' : 'Launch simulation ↓');
    const secs = (hasLab ? [['fig-1', 'Interactive model']] : []).concat(story.map(([h], k) => ['s-' + (k + 1), h]));
    $('#lab-toc').innerHTML = '<span>Contents</span><ol>' + secs.map(([a, h], k) =>
      `<li><a href="#" data-sec="${a}"><i>${String(k + 1).padStart(2, '0')}</i>${h}</a></li>`).join('') + '</ol>';
    $('#lab-story').innerHTML = story.map(([h, t], k) =>
      `<section id="s-${k + 1}"><h2><i>${String(k + (hasLab ? 2 : 1)).padStart(2, '0')} —</i> ${h}</h2><p>${t}</p></section>`).join('');
    const figs = FIGURES[id] || [];
    const f0 = hasLab ? 2 : 1;
    $('#lab-figs').innerHTML = figs.map(([src, cap, darkSrc], k) => {
      const esc = cap.replace(/"/g, '&quot;');
      const img = darkSrc
        ? `<img class="only-light" src="${src}" alt="${esc}" loading="lazy" decoding="async"><img class="only-dark" src="${darkSrc}" alt="${esc}" loading="lazy" decoding="async">`
        : `<img src="${src}" alt="${esc}" loading="lazy" decoding="async">`;
      return `<figure class="fig"><button class="fig-open" data-src="${src}" data-dark="${darkSrc || ''}" data-cap="${esc}" aria-label="Enlarge figure ${k + f0}">${img}</button>`
        + `<figcaption><span>Fig. ${k + f0}</span>${cap}</figcaption></figure>`;
    }).join('');
    $('#lab-notice').innerHTML = '<b>What is real</b> ' + p.badge;
    const pv = PROJECTS[(i + PROJECTS.length - 1) % PROJECTS.length], nx = PROJECTS[(i + 1) % PROJECTS.length];
    $('#lab-pager').innerHTML = `<a href="#${pv.id}"><span>← Previous · ${pv.n}</span>${pv.title}</a><a href="#${nx.id}" class="nx"><span>Next · ${nx.n} →</span>${nx.title}</a>`;
    $('#lab-src').href = GH + p.repo;
    try { if (hasLab) cleanup = window.Labs[id].mount($('#lab-root')); }
    catch (e) { $('#lab-root').innerHTML = `<div class="err">This simulation needs WebGL, and it failed to start: ${String(e.message || e)}</div>`; console.error(e); }
    window.scrollTo(0, 0);
  }
  function closeLab(keep) {
    if (cleanup) { try { cleanup(); } catch (e) {} cleanup = null; }
    $('#lab-root').innerHTML = ''; const was = current; current = null;
    if (!keep) { body.classList.remove('in-lab'); if (was) window.scrollTo(0, scrollY); }
  }
  function route() { const h = location.hash.replace('#', ''); if (PROJECTS.some((p) => p.id === h)) openLab(h); else closeLab(); }
  const home = () => { history.replaceState(null, '', location.pathname + location.search); route(); };
  $('#lab-back').onclick = home; $('#brand').onclick = (e) => { e.preventDefault(); home(); };
  $('#nav-home').onclick = (e) => { e.preventDefault(); home(); };
  document.querySelectorAll('[data-to]').forEach((a) => (a.onclick = (e) => {
    e.preventDefault();
    if (current) { history.replaceState(null, '', location.pathname + location.search); closeLab(); }
    const t = document.getElementById(a.dataset.to);
    requestAnimationFrame(() => t && t.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }));
  addEventListener('scroll', () => document.querySelector('#top').classList.toggle('scrolled', window.scrollY > 8), { passive: true });
  // in-page jumps on the project sheet (the hash is used for routing, so scroll instead of linking)
  const jump = (id) => { const t = document.getElementById(id); if (t) t.scrollIntoView({ behavior: 'smooth', block: 'start' }); };
  $('#lab-toc').addEventListener('click', (e) => { const a = e.target.closest('[data-sec]'); if (a) { e.preventDefault(); jump(a.dataset.sec); } });
  $('#lab-launch').onclick = (e) => { e.preventDefault(); jump('fig-1'); };
  window.addEventListener('hashchange', route); route();
})();
