/* data.js -- the text-only parts of the homepage: links, experience, education, stack.
   Edit here; main.js renders it. An entry with todo:true shows as a dashed placeholder. */
window.SITE = {
  links: [
    { label: 'GitHub', href: 'https://github.com/sashankvinnakota-jpg' },
    { label: 'LinkedIn', href: 'https://www.linkedin.com/in/sashank-vinnakota' },
    { label: 'Email', href: 'mailto:sashankvinnakota@gmail.com' },
    // { label: 'Résumé', href: 'resume.pdf' },   // drop a resume.pdf in the root and uncomment
  ],

  // Newest first. when / role / org / where / points[]
  experience: [
    { when: 'Jun – Aug 2026', role: 'Embedded Systems Engineering Intern', org: 'Accio Robotics', where: 'Bengaluru, India',
      points: [
        'Wrote production embedded C firmware on STM32 for autonomous warehouse robots: interrupt-driven, real-time, with reusable peripheral drivers.',
        'Brought up motor and sensor links over RS-485/Modbus RTU (Feetech servos), CAN (CubeMars AK60-6 brushless motors), UART, SPI and I²C, working from datasheets and registers.',
        'Built current-based homing and pick, push and pull motion sequences with state machines and behavior trees; tuned duty cycles from current feedback to cut wheel slip.',
        'Wrote a WS2812 LED driver from scratch, porting FastLED behaviour onto STM32 timers, and debugged timing differences between Blue Pill and Black Pill boards.',
        'Debugged boards with oscilloscopes, logic analyzers and STM32CubeMonitor, and wrote Python/C test sequences and reports for controller validation.',
      ] },
    { when: '2024 – Present', role: 'Embedded Systems & PCB Design Engineer', org: 'Wisconsin Robotics, Electrical Subteam', where: 'Madison, WI',
      points: [
        'Designed a multi-rail power distribution board end to end in Altium: architecture, component selection, schematic, layout, hand assembly, bring-up and validation.',
        'Wrote embedded C++ firmware for power sequencing, current monitoring and SPI/I²C/UART device drivers.',
        'Verified each board revision with oscilloscopes and power analyzers, and documented builds for the mechanical and software subteams.',
      ] },
    { when: 'Sep 2025 – Jan 2026', role: 'Data Engineering Intern', org: 'Kipi.ai', where: 'Remote',
      points: [
        'Built Python and SQL ETL/ELT pipelines on AWS, Azure and GCP.',
        'Built automated regression testing, anomaly-detection tooling and reporting dashboards for engineering data.',
      ] },
  ],

  education: [
    { when: 'Expected May 2027', role: 'B.S. Electrical Engineering', org: 'University of Wisconsin–Madison', where: 'Madison, WI',
      points: [
        'Minors in Biology, Computer Science and Data Science.',
        'Coursework: Embedded Systems (ECE 353), Embedded Signal Processing (ECE/BME 463), PCB & Microcontroller Design (ECE 315), Biomedical Instrumentation, VLSI Design, Computer Architecture, Operating Systems, Signal Processing, Machine Learning, Intro to Robotics (in progress).',
      ] },
  ],

  stack: [
    ['Microcontrollers', 'STM32 · ESP32 / ESP32-S3 · Raspberry Pi Pico (RP2040) · PSoC 6 · Arduino'],
    ['Firmware', 'Bare-metal C · embedded C++ · FreeRTOS · register-level drivers · interrupt-driven design · state machines · behavior trees · motor control'],
    ['Protocols', 'CAN · RS-485 / Modbus RTU · UART · I²C · SPI · USB · BLE (GATT, LE Secure Connections) · I²S'],
    ['Hardware & PCB', 'Altium Designer · schematic capture · 4-layer mixed-signal layout · signal and power integrity · board bring-up · hand soldering and rework'],
    ['Digital design', 'Verilog · SystemVerilog · VHDL · RTL design · testbenches · timing analysis'],
    ['Signal processing', 'ECG and PPG analysis · Pan–Tompkins · SpO₂ · IMU sensor fusion · real-time DSP · OpenCV · camera calibration'],
    ['Languages', 'C · C++ · Python · MATLAB · SQL · Java · R · Bash'],
    ['Tools', 'STM32CubeIDE / CubeMX · PlatformIO · ModusToolbox · Git · Linux · oscilloscope · logic analyzer · power analyzer · spectrum analyzer'],
  ],
};
