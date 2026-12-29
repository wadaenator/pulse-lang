// Copy of brain.pulse, the cat's brain in Pulse.
const BRAIN = "# A cat's survival brain. Eye -> Fear -> Motor is the reflex path.\n\
\n\
rt_process Fear, mailbox: 8, memory: 512.bytes do\n\
  neuron alarm[4], leak: 236, threshold: 1000, rest: 60.ms\n\
\n\
  # One reading every 4 ms: where something grows, how fast, how big.\n\
  # field: 0 left, 1 right, 2 above-left, 3 above-right\n\
  on {:loom, field, rate, size}, every: 4.ms, deadline: 5.ms do\n\
    if rate > 60 do\n\
      spike alarm[field], rate * 2 do\n\
        send Motor, {:escape, field, size}\n\
      end\n\
    end\n\
  end\n\
end\n\
\n\
rt_process Motor, mailbox: 8, memory: 512.bytes do\n\
  state busy = 0\n\
\n\
  on {:escape, field, size}, deadline: 5.ms do\n\
    if now >= busy do\n\
      if field < 2 do\n\
        if size > 50 do\n\
          act :climb, 0\n\
          busy = now + 1300.ms\n\
        else\n\
          act :jump, 0\n\
          busy = now + 600.ms\n\
        end\n\
      else\n\
        act :dash, 5 - field * 2\n\
        busy = now + 220.ms\n\
      end\n\
    end\n\
  end\n\
\n\
  on {:go, dir, close}, deadline: 40.ms do\n\
    if now >= busy do\n\
      if close do\n\
        act :pounce, dir\n\
        busy = now + 350.ms\n\
      else\n\
        act :walk, dir\n\
      end\n\
    end\n\
  end\n\
\n\
  on {:look, where}, deadline: 80.ms do\n\
    act :look, where\n\
  end\n\
end\n\
\n\
rt_process Hunger, mailbox: 4, memory: 256.bytes do\n\
  state energy = 100\n\
\n\
  on {:body, level}, every: 100.ms, deadline: 50.ms do\n\
    energy = level\n\
  end\n\
\n\
  on {:mouse, distance}, every: 20.ms, deadline: 30.ms do\n\
    if energy < 80 do\n\
      dir = 1\n\
      if distance < 0 do\n\
        dir = 0 - 1\n\
      end\n\
      send Motor, {:go, dir, abs(distance) < 90}\n\
    end\n\
  end\n\
end\n\
\n\
# Slow, unhurried work: scan the scene for something interesting.\n\
rt_process Eye, mailbox: 50, memory: 3.kb do\n\
  state scene[50] = 100\n\
  state best = 0\n\
  state where = 25\n\
\n\
  on {:patch, i, light}, every: 4.ms, burst: 50, deadline: 190.ms do\n\
    contrast = 0\n\
    repeat 20 as k do\n\
      near = scene[(i + k * 3 + 40) % 50]\n\
      contrast = contrast + abs(light - near) * (20 - k)\n\
    end\n\
    scene[i] = light\n\
    if contrast > best do\n\
      best = contrast\n\
      where = i\n\
    end\n\
    if i == 49 do\n\
      send Motor, {:look, where}\n\
      best = 0\n\
    end\n\
  after_deadline\n\
    skip\n\
  end\n\
end\n\
";
