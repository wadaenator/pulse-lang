# Writing the tasks in Pulse

Pulse is a small real-time language with ideas from Erlang. A program is a fixed set of processes; each process owns its state and handles messages one at a time, each to completion. The compiler checks that every handler meets its deadline and refuses a program whose running time it cannot bound.

## Shape of a program

    # comments start with #
    rt_process Name, mailbox: 8, memory: 512.bytes do
      state count = 0            # an integer, with its starting value
      state history[32] = 0      # a fixed list of 32 integers, all starting at 0

      on {:sample, v}, every: 5.ms, deadline: 20.ms do
        count = count + 1
        history[count % 32] = v
        if count % 16 == 0 do
          act :max, v
        end
      end
    end

- `rt_process Name, mailbox: N, memory: M.bytes do ... end` declares a process. `mailbox:` is how many messages can wait for it (1 to 256); `memory:` is its budget for state and mailbox together: each integer of state takes 4 bytes and each mailbox slot 40 bytes (use `kb` for kilobytes). A program may have several processes.
- `on {:name, field1, field2}, every: T, deadline: D do ... end` handles one message. The pattern must list the task's fields in order. A message that comes from outside the program needs `every:`, the shortest average interval between arrivals; add `burst: N` if up to N can arrive together. `deadline:` is the longest time from arrival to the end of the handler, and must not be above the task's response limit. Times are written with units: `5.ms`, `200.us`, `1.s`.
- Each message name must have exactly one handler in the whole program.

## Statements

- `x = expression` sets a state variable, or creates a local variable if no state of that name exists. Locals last only for one handler run.
- `list[i] = expression` sets a list element. Indices outside the list are clamped to the first or last element.
- `if condition do ... end` and `if condition do ... else ... end`. There is no `elif`: nest another `if` inside `else`.
- `repeat 20 as k do ... end` is the only loop. It runs exactly the given fixed number of times (at most 1,000), with `k` going from 0 upward. The count cannot come from a variable.
- `act :name, expression` does an action. Actions leave when the handler finishes.
- `send Process, {:name, value, ...}` sends a message to another process (or the same one). Messages sent by the program itself need no `every:`.
- `skip` does nothing.

## Expressions

Integers only (32 bits, wrapping on overflow). Operators: `+ - * / %`, comparisons `== != < > <= >=` (1 for true, 0 for false), `and`, `or`, `not`, and parentheses. `/` and `%` truncate toward zero; dividing by zero gives 0. Functions: `abs(x)`, `min(a, b)`, `max(a, b)`. `now` is the current time in milliseconds. A number can carry a unit, which converts it to milliseconds: `300.ms` is 300, `2.s` is 2000.

## Reserved words

These cannot be used as names: `rt_process on state neuron spike do end if else repeat as act send skip after_deadline now abs min max and or not`.

## Not available

There are no functions you can define, no `while`, no `for` over a variable count, no strings, no floating point, no `return`. The compiler reports these and any deadline it cannot prove with the line number.
