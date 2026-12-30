
# Round 4: two cores, and you build the sharing yourself

These tasks run on both cores of the RP2350 at the same time, as in round 3, but this time there is no ready-made inbox between the cores: your program shares data between them itself.

- Every message arrives on **core 0**. Core 1 does nothing unless your program gives it work.
- The work is sized for each language, so the numbers in your task texts are meant for your language.
- The two cores really run in parallel. Data that one core writes while the other reads or writes it must be shared safely (see your language's section). The test cannot always tell an unsafe program on the computer; the chip runs every program three times, and a result that differs between runs or breaks a rule counts as a failure.
- Times can fall between whole milliseconds (for example 5.05 ms); `now` is rounded down.
- For C and Python, the test on the computer runs both cores as two real threads in real time. It checks values, order and the task's rules exactly, but times only roughly: up to 20 ms late is allowed there, because the computer is not a real-time machine, and the computer is much faster than the chip, so it will rarely be overloaded. The exact times, and what happens under overload, are measured on the chip.
- After each test, a section "Timing on the chip" gives estimates for the chip. It is advice, not part of the test; read it.
