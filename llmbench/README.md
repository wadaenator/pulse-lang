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
