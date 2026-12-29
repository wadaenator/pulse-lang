# Writing the tasks in C

Write one C11 file that includes `bench.h` and defines this function:

    #include "bench.h"

    static int32_t count = 0;          /* state lives in static variables */

    void handle(int msg, const int32_t *a, int32_t now) {
        if (msg == MSG_SAMPLE) {       /* a[0], a[1], a[2] are the message's fields in the task's order */
            count = count + 1;
            if (count % 16 == 0) act(ACT_MAX, a[0]);
        }
    }

- `bench.h` is generated for each task. It defines `MSG_<NAME>` for every message (for example `MSG_BUTTON`) and `ACT_<NAME>` for every action (for example `ACT_PRESS`), using the upper-case names from the task, and declares `void act(int action, int32_t value);`. It includes `<stdint.h>`.
- `handle` is called once for every message, with `now`, the current time in milliseconds. Call `act` for each action, in order; it takes effect at once.
- Keep all state in `static` variables at file level, set to the task's starting values. Use 32-bit integers (`int32_t`); use a wider type only for intermediate results that could overflow.
- You may use `<stdint.h>`, `<stdlib.h>` (for `abs`) and `<string.h>`. Do not use `malloc`, `printf`, files, floating point or `main`.
- In C, `/` and `%` on integers already truncate toward zero. Signed overflow is undefined behaviour and the tests run with sanitizers that report it, as well as any out-of-bounds array access.
- The tests build with `gcc -std=c11 -O1 -Wall` plus address and undefined-behaviour sanitizers, and stop a run that takes longer than 10 seconds.
