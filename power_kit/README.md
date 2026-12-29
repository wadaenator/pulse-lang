# Pulse power run kit

Measures how much energy the cat brain costs in Pulse and in MicroPython (native code), on both cores of the RP2350, with the FNIRSI FNB58 meter. Total time: about 50 minutes, mostly waiting.

## What is in the kit

| File | What it runs |
| --- | --- |
| `pulse_power_riscv.uf2` | Pulse brain on core 1, RISC-V |
| `pulse_power_arm.uf2` | Pulse brain on core 1, Arm |
| `micropython_native_arm.uf2` | Same brain in MicroPython native code, Arm |
| `micropython_native_riscv.uf2` | Same, RISC-V (not yet tried on the board; skip it if nothing appears on the serial port) |
| `analyze_power.py` | Cuts the meter log into phases and prints the results tables |

Every firmware repeats the same schedule for as long as it runs:

1. **Marker**: 3 s busy, then 2 s asleep. The script uses this to find the phases in the log.
2. **BUSY**, 60 s: the brain runs a tick every 1 ms and the core spins between ticks.
3. Marker, then **SLEEP**, 60 s: the brain runs a tick every 1 ms and the core sleeps between ticks. This is the realistic case.
4. Marker, then **IDLE**, 60 s: no brain. This is the board's baseline.

One full cycle takes 3 min 15 s.

## Setup (once)

1. Plug the FNB58 into the iMac, and the Pico into the FNB58's output with your usual cable. The serial port still works through the meter.
2. Install a logger on the iMac. Either:
   - **OpenFNB58** (macOS app, github.com/yeckel/OpenFNB58, releases page, `OpenFNB58-macos.dmg`). It connects over USB or Bluetooth and exports CSV. Or:
   - **usb-multimeter** (Python): `python3 -m venv fnb && fnb/bin/pip install usb-multimeter`. It writes plain text that the script also reads.
3. Use the same cable and USB port for every run, and leave the meter's settings alone between runs.

## Each run (4 times, about 12 minutes each)

1. Hold BOOTSEL, plug in, release. Tell Claude "done", and Claude copies the firmware, as before. Or drag the file onto the RP2350 drive yourself.
2. Start logging in OpenFNB58 or usb-multimeter.
3. Optional: watch the serial output with `screen /dev/tty.usbmodem<number>`. Each phase is announced, with "Same behaviour as the simulator: YES" after the first cycle.
4. Leave it alone for **at least 11 minutes** (three full cycles plus margin). Don't touch the cable or the board.
5. Stop logging and save the log with a clear name: `pulse_riscv.csv`, `pulse_arm.csv`, `micropython_arm.csv`, `micropython_riscv.csv`.

Order: Pulse RISC-V, Pulse Arm, MicroPython Arm, MicroPython RISC-V.

## Analysis

```
python3 analyze_power.py pulse_riscv.csv pulse_arm.csv micropython_arm.csv micropython_riscv.csv --plot
```

(`--plot` needs matplotlib: `pip3 install matplotlib`.) The script prints:

- current, power and energy per minute for each phase of each run
- the cost of the brain itself (each phase minus IDLE in the same run)
- ratios between runs for the SLEEP phase

Each `_phases.png` plot shows the trace with the phases coloured and labelled. Check that the labels look right: BUSY highest, IDLE lowest. Paste the tables (and the plots if you like) into the chat for the white paper.

## If something goes wrong

- **"found N markers; need at least 3 complete phases"**: the log is too short or started too late. Log for longer.
- **The labels look wrong in the plot**: send the CSV, and Claude will check it.
- **MicroPython RISC-V shows nothing on serial**: skip that run; three runs still give the Pulse against MicroPython comparison on Arm and the Pulse comparison across chips.
