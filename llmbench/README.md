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
