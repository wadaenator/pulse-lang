# Experiment 14: programs written by language models

Twelve small real-time tasks (`tasks/`), solved by Claude Haiku, Sonnet and Opus in Pulse, C and Python, each as a
separate agent with only `guides/common.md` plus the guide for its language.

- `harness/tasks.js`: task definitions, input traces and reference behaviour; `harness/run.js` checks one solution
  and logs the attempt (`node harness/run.js 01 pulse file.pulse`).
- `golden/`: my reference solutions in all three languages.
- `work/<model>_<language>/sol/`: the models' final solutions; `logs/` and `snapshots/`: every test run.
- `board/`: `gen.js` turns all passing solutions into a Pico firmware (C and Pulse) and frozen MicroPython modules;
  `main.c` and `mp_main.py` time every message on the chip.
- `results/`: the board output on the Pico 2 W's Arm core (C and Pulse, and MicroPython).

## Round 2

Five harder tasks (R1–R5 in `tasks/`, defined in `harness/tasks2.js`) state only the goal. Solutions are in `work/r2-<model>-<language>/sol/`, attempt logs in `logs/r2-*.jsonl`, board timings in `results/*r2*`. Build the board firmware with `ROUND=2 node board/gen.js`, then CMake with `-DGEN=gen2`. `harness/exec.js` runs any solution over a list of messages on the computer and gives each program its own expected result on the board.

All 45 programs passed on the computer. On the board, Opus's C solution for R3 took 1.56 ms (Arm) and 2.13 ms (RISC-V) against a 1 ms limit, because 64-bit modulo is a library call on both cores; Sonnet's Python packet parser had one 6.3 ms pause against 5 ms. Every Pulse program stayed under 30 µs in R3.

## Round 3: two cores

Two tasks (D1, D2 in `harness/tasks3.js`) need both RP2350 cores: every message arrives on core 0 and the work only fits if core 1 takes part. Pulse places a process with `rt_process Name, core: 1, ...`; C writes `handle()` and `core1_main()` and is tested with ThreadSanitizer; Python writes `handle()` and `core1()`, run as MicroPython's second thread. The guides are `guides/twocore_*.md`. Board firmware: `board3/` (`node board3/gen.js`, then CMake; MicroPython with `FROZEN_MANIFEST=board3/gen/mp/manifest.py`). The harness now also prints chip-timing notes after each test.

All 24 programs (18 from the models, 6 references) gave the reference's values in order on the board. C and Pulse met every limit on Arm and RISC-V; Python missed the 100 µs touch reflex 4 times in 528 in each of its four programs (slowest about 200 µs). Results are in `results/*r3*`.
