
## Two cores in Pulse, round 4

As in round 3, give a process `core: 1` to place it on core 1; processes never share state, so there is nothing to lock. Some details matter more this round:

- `send` and `act` both take effect when the handler finishes, not where they appear in the handler. To start work on both cores at the same time, one handler should send the two pieces of work to two processes, one on each core.
- A handler only waits for handlers on its own core. A long handler on core 0 delays every other handler on core 0.
- **When messages come faster than declared.** `every:` is the rate the program is built for; the compiler checks deadlines and each core's load against it, and refuses a program that could need more than 100% of a core. Messages may still arrive faster: then a full mailbox drops the oldest message of that process, and a handler can say what to do with a message that would finish after its deadline:

        on {:job, v}, every: 1.ms, deadline: 5.ms do
          ...                      # normal work
        after_deadline
          skip                     # runs instead when the normal work would end after the deadline
        end

  The `after_deadline` part is chosen when the message starts, if the normal part could not end in time.
