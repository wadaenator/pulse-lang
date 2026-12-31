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

## Round 4: no inbox, and a storm

Four tasks (`harness/tasks4.js`, sized per language; task texts in `tasks/r4-<language>/`): E1 split sum, E2 consistent snapshot, E3 a hand-built queue, E4 the storm (sample rate rising from 1,000 to 15,000 per second, beyond capacity, with a 100 µs touch reflex throughout). C gets only shared memory, atomics and one lock; Python shared variables and one lock. Guides: `guides/r4_*.md`. Solutions: `work/r4b-*` (a first attempt, r4, was discarded because its work function could be replaced by a lookup table). Board firmware: `board4/` — one run per boot, three runs per program, results kept in RAM across reboots.

On the board every C and Pulse program met every rule in the storm on both instruction sets, except Opus's C split sum (64-bit arithmetic; too slow). The storm exposed a fault in the two-core Pulse scheduler (a lagging virtual clock under overload), fixed in `pulse_sched_mc.h`; `results/llm_bench_r4_arm_before_fix.txt` keeps the run before the fix. MicroPython could not take in messages fast enough in the storm and missed the 100 µs limit in E2.

### Storm follow-up: MicroPython fed by C

`board4/cmod/stormgen` is a small MicroPython C module that generates and times the storm, so MicroPython pays one call per message; build with `USER_C_MODULES=board4/cmod/micropython.cmake` and `board4/mp_storm.py` as main. An empty program (`board4/storm_empty_program.py`) gives the baseline. Result (`results/mp_storm_cfeed_arm.txt`): most of the round-4 collapse was the Python replay; fed by C, MicroPython keeps up to about 5,000 messages per second, then shows ~12 ms pauses and late touches even with an empty program.

### Last board runs

- **Round 3 again** (`results/llm_bench_r3_again_{arm,riscv}.txt`): the same programs with the current compiler and early release. The D1 checksum in Pulse went from 398–609 to 307–343 µs on Arm (C 278–298) and from 405–623 to 315–365 µs on RISC-V (C 341–344). Short messages hardly gained.
- **Haiku's C for E2–E4** (`results/llm_bench_r4c_arm_haikuC_*.txt`): in images of their own, because their static queues do not fit beside the other programs. All passed; Arm only.
- **Repeat of the r4c C and Pulse run** (`results/llm_bench_r4c_arm_repeat.txt`): averages per program within 0.4% (E1, E3, E4) and 3% (E2) of the first run.
- **Python** (`results/mp_r4c_arm.txt`, `results/mp_best_arm.txt`): the models' and the tuned programs pass E1 and E3 and miss the 100 µs limit in E2. Their storm runs use the Python replay, which itself falls behind, so they do not measure the programs fairly; see the storm follow-up above.
