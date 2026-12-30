// Chip profiles for Pulse's deadline check. With a profile the compiler uses its calibrated cost table
// (about 2 cycles per step in timing mode); cyclesPerStep is the measured worst ratio plus a margin.
// Dispatch: measured on the board for 0 to 62 waiting messages (2026-12-29, about 1.6 million trials per queue length):
// RISC-V 903 + 29.2 cycles per waiting message (2,714 at 62), Arm 842 + 32.8 (2,875 at 62). The compiler charges
// base + per-message cost times (sum of mailboxes - 1), rounded up. ESP32 from its board run (1,531 to 5,796).
// That is the original scan-all scheduler (pulse_sched_scan.h). The default scheduler keeps one queue per handler;
// board suite 4 (2026-12-29, 7 handlers): worst 733 cycles on RISC-V and 702 on Arm, whatever the queue length.
// Its allowance is queueBase + queuePerHandler * handlers: about 12 (RISC-V) and 10 (Arm) cycles per handler head
// compared, plus the costliest output flush seen; 824 and 770 cycles for 7 handlers. Not yet measured on the ESP32,
// which therefore keeps its higher scan figures.
module.exports = {
  // RISC-V, timing mode (the default): worst measured 2.67 cycles per step on the board (Fear:loom), 4.3 million runs per handler.
  'rp2350-riscv': { name: 'RP2350 RISC-V at 150 MHz', hz: 150e6, cyclesPerStep: 3, queueBase: 740, queuePerHandler: 12, dispatchBase: 910, dispatchPerMessage: 29.3, interruptCycles: 1700 },
  // RISC-V, compiled with PULSE_FAST and the autotuned flags below: worst measured 2.12 on the board. Faster and tighter, but step counts track work less closely.
  'rp2350-riscv-fast': { name: 'RP2350 RISC-V at 150 MHz, tuned', hz: 150e6, cyclesPerStep: 2.3, queueBase: 740, queuePerHandler: 12, dispatchBase: 910, dispatchPerMessage: 29.3, interruptCycles: 1700,
    cflags: '-O2 -funroll-loops -fno-ivopts -falign-loops=8 -fno-gcse -fpeel-loops -fno-tree-vrp -DPULSE_FAST' },
  // Arm has its own costs: a loop round is about 6 cycles and a spike about 100 there (board, 2026-12-24).
  // Timing mode: refitting today's board data to these costs gives a worst of 2.49 cycles per step (Fear:loom); to be confirmed on the board.
  'rp2350-arm': { name: 'RP2350 Arm at 150 MHz', hz: 150e6, cyclesPerStep: 2.8, queueBase: 700, queuePerHandler: 10, dispatchBase: 850, dispatchPerMessage: 32.8, interruptCycles: 1300, cost: { loop: 3, spike: 50 } },
  // Arm, PULSE_FAST with the RISC-V-tuned flags: refitted worst 2.12.
  'rp2350-arm-fast': { name: 'RP2350 Arm at 150 MHz, tuned', hz: 150e6, cyclesPerStep: 2.4, queueBase: 700, queuePerHandler: 10, dispatchBase: 850, dispatchPerMessage: 32.8, interruptCycles: 1300, cost: { loop: 3, spike: 50 },
    cflags: '-O2 -funroll-loops -fno-ivopts -falign-loops=8 -fno-gcse -fpeel-loops -fno-tree-vrp -DPULSE_FAST' },
  // Dual-core profiles: the brain alone on core 1 (no interrupts there), while core 0 runs USB and other work.
  // Both cores share SRAM, so contention replaces the interrupt allowance. Board, 2026-12-24, about 500,000 runs per handler.
  // RISC-V: worst 3.33 cycles per step on core 1 (Fear:loom).
  'rp2350-riscv-dual': { name: 'RP2350 RISC-V at 150 MHz, brain on core 1', hz: 150e6, cyclesPerStep: 3.8, queueBase: 740, queuePerHandler: 12, dispatchBase: 910, dispatchPerMessage: 29.3, interruptCycles: 0 },
  // Arm: worst 3.62 cycles per step on core 1.
  'rp2350-arm-dual': { name: 'RP2350 Arm at 150 MHz, brain on core 1', hz: 150e6, cyclesPerStep: 4.1, queueBase: 700, queuePerHandler: 10, dispatchBase: 850, dispatchPerMessage: 32.8, interruptCycles: 0, cost: { loop: 3, spike: 50 } },
  // ESP32 (NodeMCU WROOM-32, Xtensa LX6, 240 MHz, Wi-Fi off), board 2026-12-26, 2.17 million runs per handler.
  // Timing mode: worst 5.23 cycles per step (loop rounds). FreeRTOS ticks reach both cores (about 1,100 cycles each),
  // and a dispatch measured up to 5,796 cycles with a nearly full queue, so both allowances are set from those.
  'esp32': { name: 'ESP32 (Xtensa LX6) at 240 MHz', hz: 240e6, cyclesPerStep: 6, dispatchBase: 1540, dispatchPerMessage: 68.8, interruptCycles: 1300, intakeCycles: { adc: 60000, default: 2000 } }  /* adc: one read took up to 233 µs on the CYD (2026-12-30) */
};
