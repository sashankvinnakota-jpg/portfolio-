# Portfolio — Sashank Vinnakota

**Live site: https://sashankvinnakota-jpg.github.io/portfolio-/**

An engineering notebook: five embedded projects, each one opening into an interactive
simulation that runs in the browser, alongside photographs from the bench.

Static site. No build step, no dependencies, no framework — open `index.html` and it runs.
The 3D is [three.js](https://threejs.org) r128, vendored in `lib/`.

## The projects

| # | Project | Platform | Source |
|---|---|---|---|
| 01 | ESP32 Smart Hub | ESP32-S3 · BLE · I²S · TFT | [esp32-smart-hub](https://github.com/sashankvinnakota-jpg/esp32-smart-hub) |
| 02 | Wearable Health Monitor | ESP32 · IMU · PPG · OLED | [wearable-health-monitor](https://github.com/sashankvinnakota-jpg/wearable-health-monitor) |
| 03 | Pacemaker Pulse Detection | Raspberry Pi Pico · DSP | [pico-pacemaker-pulse-detection](https://github.com/sashankvinnakota-jpg/pico-pacemaker-pulse-detection) |
| 04 | Camera Playground | XIAO ESP32-S3 · OpenCV | [esp32-camera-vision](https://github.com/sashankvinnakota-jpg/esp32-camera-vision) |
| 05 | PSoC Cipher Game | PSoC 6 · FreeRTOS · UART | [psoc-freertos-cipher-game](https://github.com/sashankvinnakota-jpg/psoc-freertos-cipher-game) |

Each project page carries a "What is real" note saying which parts of the simulation are
ported from the firmware and which the browser is faking.

## Running it locally

```bash
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Opening `index.html` straight from the filesystem mostly
works, but a server avoids `file://` restrictions on the textures.

## Deploying

GitHub Pages serves `main` from the repository root — Settings → Pages → Deploy from a
branch, `main`, `/ (root)`. Pushing to `main` republishes the site a minute or so later.

## Layout

| Path | What it is |
|---|---|
| `index.html` | The whole site: homepage plus the project view |
| `theme.css` | Notebook theme — palette, homepage sections, project-page layout |
| `style.css` | Lab internals (panels, tables, sliders) used inside the simulations |
| `js/data.js` | Homepage text: links, experience, education, technical stack |
| `js/main.js` | Project list, write-ups, photo captions, lightbox, routing |
| `js/studio.js`, `js/common.js` | Shared three.js rendering helpers |
| `js/hub-*.js`, `js/lab-*.js`, `js/pace-dsp.js` | The five project simulations |
| `img/full`, `img/thumb` | Bench photographs |
| `img/vid` | Short clips |
| `lib/` | three.js r128 and OrbitControls, vendored |

## Making changes

**A bench photo.** Put the image in `img/full/` and a smaller copy in `img/thumb/` under the
same name, then add a line to `SHOTS` in `js/main.js`:

```js
['my-photo', 'A caption describing what is in the frame.'],
```

**A clip.** Put `name.mp4` and a poster `name.jpg` in `img/vid/`, then add `'vid'` as a third
item on the line:

```js
['my-clip', 'What the clip shows.', 'vid'],
```

**Marking a project in progress.** Add its id to `STATUS` in `js/main.js`:

```js
const STATUS = { wearable: 'In progress', camera: 'In progress' };
```

**Experience, education, technical stack.** Edit `js/data.js` — it is plain data, no markup.

**Colours.** Both themes are CSS custom properties at the top of `theme.css`; the dark set
lives under `:root[data-theme="dark"]`. Canvas drawing inside the simulations reads those same
values at runtime through `window.PAL`, so changing a variable changes the scope traces too.

## Licence

Code is free to read and learn from. The photographs, the written project notes and the
personal content are mine — please don't republish those as your own.
