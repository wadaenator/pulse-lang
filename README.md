# Pulse

Pulse is a small real-time language that grew out of Erlang, BEAM and Elixir. Programs are actors
(`rt_process`) with message handlers that carry deadlines, and spiking neurons as a built-in. The compiler
refuses any program whose timing it cannot bound: unbounded loops, circular message paths, more than 100%
load, or a deadline it cannot prove. It emits plain C for microcontrollers. The demo is a survival cat whose
brain dodges hawks, snakes, dogs and falling flower pots, and hunts mice.

This is a research prototype by Mano Casteleijn, written with Claude. The timing and energy figures were
measured on real boards: a Raspberry Pi Pico 2 W (RP2350, both its RISC-V and its Arm cores), an ESP32 NodeMCU WROOM-32 and
an ESP32-2432S028 "Cheap Yellow Display".

## Start in five minutes

**In your browser, nothing to install.** Open the playground, pick an example, break it and see what the compiler
says: https://wadaenator.github.io/pulse-lang/playground/

**On your computer**, with Node 18 or later:

    git clone https://github.com/wadaenator/pulse-lang
    cd pulse-lang
    node pulse.js check playground/examples/1-reflex.pulse
    node pulse.js check playground/examples/2-too-late.pulse     # this one is refused, and tells you why

**On a Raspberry Pi Pico 2 or Pico 2 W.** Hold BOOTSEL while you plug it in, copy
[`hello_pico2.uf2`](https://github.com/wadaenator/pulse-lang/raw/main/pico_start/ready/hello_pico2.uf2) to the drive that appears, and open its serial port: it counts the seconds. An
LED on pin 15 blinks, and a button from pin 14 to ground makes it blink fast. To run a program of your own you
need the [Pico SDK](https://github.com/raspberrypi/pico-sdk) and CMake:

    cd pico_start
    cmake -B build -DPROGRAM=../my.pulse && cmake --build build      # then copy build/pulse_start.uf2

A deadline that cannot be met stops the build, with the line and the reason.

**We are looking for testers.** Write a small program that you need yourself, and open an issue about the place
where you got stuck. That helps more than anything else.

## Pulse for C and Python programmers

With C you can get everything right yourself, with Python you are finished quickly, and with Pulse you know
before flashing whether the program responds in time. A program is a set of processes that send each other
messages. Each handler states how often its message comes and how soon it must be finished:

    rt_process Reflex, mailbox: 4, memory: 1.kb do
      on {:touch, x: 0..4095}, every: 4.ms, deadline: 100.us do
        act :ack, x
      end
    end

- **Time is part of the language.** The compiler works out the longest possible running time of every handler
  and refuses a program that cannot meet its deadlines. In C and Python you find out by testing.
- **Overload has a defined outcome.** A full mailbox drops its oldest message, and `after_deadline` says what
  happens to work that would finish late.
- **Two cores without locks in the program.** Processes share no memory; `core: 1` moves one to the other core.
- **Whole classes of bugs cannot be written.** No pointers, heap, garbage collector, unbounded loops or
  recursion. Memory use is fixed at compile time.
- **Plain code can still be fast.** Pulse compiles to C. Given a range such as `0..4095`, the compiler replaces
  costly divisions itself.
- **Short to read, and learnable by language models from a short guide.** In the latest benchmark round the
  models' Pulse programs were 38% shorter than their C and had about as many lines as their Python. With only a
  guide of about 1,000 words, all 12 Pulse programs passed, as in C and Python, though with more test runs
  (18 against 13). The compiler says what is wrong before anything runs. How easily people read Pulse has not
  been tested.

What you give up: whole numbers only, fixed loop limits and almost no libraries, so networking, text and
floating point stay in C or Python. The time bounds rest on costs measured per chip: a strong check, not a
mathematical proof, and cautious enough to refuse some programs that would have fitted. Carefully written C
remains the speed ceiling.

## Contracts

A function can state what it needs and what it promises, and an output can have a range. The compiler proves all
of it before the program runs, or refuses the program; nothing is left to check at run time.

    output :duty: 0..255, to: pin(4)

    fn mix(s, j) do
      requires s >= 0 and s < 1048573 and j >= 0 and j < 1000
      ensures result >= 0 and result < 1048573
      return (s * 33 + s / 32 + j) % 1048573
    end

- `requires` must hold at every call, `ensures` for every value the `requires` allow. A contract can use the
  function's values, other functions and, in `ensures`, `result`.
- An `act :duty, x` is refused unless `x` is proven to stay in 0..255.
- The proof follows value ranges through the program; if that does not settle it and there are at most about a
  million cases, the compiler tries every one. A false promise is refused with an example: `for s = 856748,
  j = 0 the result is 1036559`. A true promise that it cannot prove is refused too.

The idea comes from verified languages such as [Rattle](https://github.com/anthropics/rattle). The strength does
not: Rattle's proofs are machine-checked down to the executable, while Pulse relies on its own compiler being
right, which is tested with random programs (`test/contract.js`, `test/range.js`).

## C code beside Pulse

Pulse has no screens, sound, USB or radio, and will not get them: their timing varies, and every program would pay
for that. Instead a program can pass values to C or C++ code of your own, and take messages from it:

    input {:key, code: 0..255}, from: extern, every: 20.ms
    output :place: 0..30, to: extern

Pulse then runs on core 1 and your C on core 0. The compiler writes a header with one function to call per input
(`pulse_give_key(code)`) and one to write per output (`void pulse_out_place(int32_t value)`); your code also has the
usual `setup()` and `loop()`. `pico_start/cat.pulse` and `cat.c` are a complete example, a cat in your serial terminal:

    cd pico_start
    cmake -B build -DPROGRAM=cat.pulse -DWITH=cat.c && cmake --build build

- **Neither side waits for the other.** If your C is slow, the newest 31 values are kept and the older ones counted
  as lost. If it sends too fast, a message waits (8 at most), and Pulse takes one per `every:`.
- **Ranges hold in both directions.** An output with a range is proven to stay in it; a message value outside its
  range is moved to the nearest end.
- **A deadline ends at the hand-over.** What your C does with a value, and when, is not checked.
- Such a program cannot use `core: 1`, and the Pico starter is the only board file that supports it so far. Heavy
  memory traffic from your C, such as a video signal, can slow Pulse down a little; that has not been measured.

## Main results

| | |
| --- | --- |
| Cat brain, one 1 ms tick | 3.8–4.0 µs on Arm, 4.5–4.8 µs on RISC-V (RP2350, 150 MHz) |
| Energy per cat per tick | 64 nJ on Arm, 69 nJ on RISC-V, rising in a straight line up to 32 cats |
| Against MicroPython native code, same Arm core | about 220 times less energy and 180 times less compute time per tick |
| Worst reflex bound proved by the compiler | 26.5 µs (Arm), 29.8 µs (RISC-V), against a 5 ms deadline |
| Model-written programs on Arm, one benchmark round | Pulse 157–163 ns, C 280–313 ns, C tuned by hand 200 ns; C stays faster for very short messages |
| Scheduler dispatch | 733 cycles worst case, independent of how full the queue is |

## Live page

`site/` is the live simulation: the cat in its garden, with buttons to switch the scheduler, throw threats,
slow time down and edit the brain's Pulse code in the page. It needs no build step:

    cd site && python3 -m http.server 8000    # then open http://localhost:8000

It is also served at https://wadaenator.github.io/pulse-lang/site/. The page uses its own copy of the compiler and simulator
from the first prototype; it runs the brain without a chip profile, so the results match Experiment 1.

## Layout

| Path | What it is |
| --- | --- |
| `playground/` | The browser playground; examples are in `playground/examples/` |
| `pulse.js` | Command line: check a program or write its C code |
| `pico_start/` | Starter project: your program on a Pico 2, with timer, pins, analog inputs and a log over USB |
| `brain.pulse` | The cat's brain in Pulse |
| `compiler.js` | Parser, checker and C/JavaScript back ends |
| `targets.js` | Chip profiles: measured cost per step, dispatch and interrupt allowances |
| `pulse_rt.h`, `pulse_sched.h` | C runtime and the default scheduler (one queue per handler) |
| `pulse_sched_scan.h` | The original scheduler, which scans every waiting message; kept for comparison |
| `runtime.js`, `world.js`, `site/` | JavaScript simulator, the garden, and a live page (`python3 -m http.server` in `site/`) |
| `test/test.js` | Compiler tests: C matches JavaScript, bounds cover every board measurement, unsafe programs are refused |
| `to_python.js`, `micropython*/` | MicroPython back end and the MicroPython comparison firmwares |
| `pico/` | Pico 2 W cat and power-test firmware |
| `board/`, `board2/`, `board3/`, `board4/` | Board suites: handler timing, dual core, flash, interrupts, autotuning, dispatch cost |
| `scale/` | Scale test: up to 32 independent cats on one core |
| `tune/` | Worst-case autotuner for GCC flags |
| `esp32/` | ESP32 timing suite (ESP-IDF) |
| `esp32_screen/`, `esp32_cat/` | Cheap Yellow Display: screen test, and the cat on screen (garden on core 0, brain on core 1) |
| `power_kit/` | Analysis scripts for FNIRSI FNB58 meter logs (`analyze_power.py`, `analyze_scale.py`) |

## Run

Node 18 or later and gcc:

    node test/test.js    # all compiler tests
    node report.js       # time and memory limits per handler
    node bench.js 200    # compare the two schedulers in simulation

Pico firmware: Pico SDK 2.2 with `PICO_SDK_PATH` set, then CMake in the firmware's folder with
`-DPICO_PLATFORM=rp2350-riscv` or `rp2350-arm-s`. ESP32 firmware: ESP-IDF 5.4, `idf.py build`.
MicroPython firmware: build the rp2 port for `RPI_PICO2` with `FROZEN_MANIFEST` pointing at a
`micropython*/manifest.py`. The emulator scripts use the rp2040js package (with RP2350 support), or the path
in `RP2350JS`; `tune/tune.py` takes the RISC-V `nm` from `RISCV_NM`.

## Limits

Time bounds rest on measured worst cases per chip (cost per step, dispatch, interrupts), not on a formal
proof of the hardware. There are no supervisors, no BEAM link and no NIR import yet. The MicroPython RISC-V
build does not run its test schedule.

## Licence

MIT, see `LICENSE`.

## Devices: the Pulse pet (Experiment 15)

Pulse programs can now bind messages and actions to real devices:

    input {:touch, x, y}, from: touch, every: 20.ms
    input {:light, level}, from: adc(34), every: 100.ms
    output :red, to: pin(4), active: low

An input is read at its interval and gives at most one message per interval, so the compiler's rates hold on the hardware; the compiler also counts the cost of reading each device (`intakeCycles` in `targets.js`). `pet.pulse` is a small pet for the ESP32-2432S028 ("Cheap Yellow Display") using its touch screen, BOOT button, light sensor, RGB LED and speaker; `esp32_pet/` is the ESP-IDF project (`node -e` with `toC` regenerates `esp32_pet/main/brain.gen.c`, then `idf.py build`). On the board every handler answered within 255 µs of its message's arrival, inside the compiler's bound of 300 µs.
