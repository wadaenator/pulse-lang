
# Round 3: two cores

These tasks run on the RP2350's two cores at the same time. The same rules apply as above, with these changes:

- Every message arrives on **core 0**. Core 1 receives nothing unless your program passes work to it.
- The work in these tasks does not fit beside the response limits on one core, so part of it must run on core 1. The two cores really run in parallel, so any data both cores touch must be shared safely (see your language's section).
- Times in these tasks can fall between whole milliseconds (for example 5.1 ms); `now` is rounded down.
- For C and Python, the test on the computer runs both cores as two real threads in real time. It checks every action's value and order exactly, but times only roughly: actions may be up to 20 ms late there, because the computer is not a real-time machine. The exact times are measured later on the chip.
- After each test, a section "Timing on the chip" gives estimates for the chip. It is advice, not part of the test; read it.
