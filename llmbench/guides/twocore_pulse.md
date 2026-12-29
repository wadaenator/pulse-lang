
## Two cores in Pulse

Give a process `core: 1` to place it on core 1; without it a process runs on core 0:

    rt_process Worker, core: 1, mailbox: 4, memory: 1.kb do
      on {:job, v}, every: 10.ms, deadline: 10.ms do
        ...
      end
    end

- Each core has its own scheduler. A handler only waits for handlers on its own core, and the compiler checks every deadline and each core's load separately.
- A message from outside goes to whichever process handles it, on its core. `send` works the same between cores as within one; the message joins the other core's queue when the sending handler finishes.
- Processes never share state, so there is nothing to lock.
