// Written by build.js from examples/*.pulse
const EXAMPLES = [
 {
  "id": "reflex",
  "title": "A reflex beside slow work",
  "win": 10000,
  "src": "# Every touch must be answered within 100 µs,\n# while a slow job runs beside it.\n# Try it: change \"repeat 200\" to \"repeat 900\".\n\noutput :ack, to: pin(15)\noutput :sum, to: log\n\nrt_process Reflex, mailbox: 4, memory: 1.kb do\n  on {:touch, x: 0..4095}, every: 4.ms, deadline: 100.us do\n    act :ack, x\n  end\nend\n\nrt_process Slow, mailbox: 4, memory: 1.kb do\n  state total = 0\n  on {:sample, v: 0..1023}, every: 1.ms, deadline: 1.ms do\n    s = v\n    repeat 200 as i do\n      s = (s * 33 + i) % 1009\n    end\n    total = (total + s) % 100000\n    act :sum, total\n  end\nend\n"
 },
 {
  "id": "too-late",
  "title": "Too late: refused",
  "win": 10000,
  "src": "# Refused: the slow job can make a touch wait too long.\n# To fix it, move the slow job to the second core:\n# rt_process Slow, core: 1, mailbox: 4, memory: 1.kb do\n\noutput :ack, to: pin(15)\noutput :sum, to: log\n\nrt_process Reflex, mailbox: 4, memory: 1.kb do\n  on {:touch, x: 0..4095}, every: 4.ms, deadline: 100.us do\n    act :ack, x\n  end\nend\n\nrt_process Slow, mailbox: 4, memory: 1.kb do\n  on {:sample, v: 0..1023}, every: 1.ms, deadline: 1.ms do\n    s = v\n    repeat 1000 as i do\n      s = (s * 33 + i) % 1009\n    end\n    act :sum, s\n  end\nend\n"
 },
 {
  "id": "overload",
  "title": "Overload",
  "win": 100000,
  "src": "# Below, let messages arrive 5 times faster than promised:\n# work that would be too late is skipped. At 25 times,\n# the oldest samples are dropped too. Touches still work.\n\noutput :ack, to: pin(15)\noutput :out, to: log\n\nrt_process Reflex, mailbox: 4, memory: 1.kb do\n  on {:touch, x: 0..4095}, every: 4.ms, deadline: 100.us do\n    act :ack, x\n  end\nend\n\nrt_process Worker, core: 1, mailbox: 32, memory: 2.kb do\n  on {:sample, v: 0..1048572}, every: 500.us, deadline: 2.ms do\n    s = v\n    repeat 1000 as i do\n      s = (s * 33 + s / 32 + i) % 1048573\n    end\n    act :out, s\n  after_deadline\n    skip\n  end\nend\n"
 },
 {
  "id": "promise",
  "title": "A false promise",
  "win": 10000,
  "src": "# A function can promise something about its result.\n# This promise is false, and the compiler shows why.\n# To fix it, change 1000000 to 1048573.\n\noutput :out, to: log\n\nfn mix(s, j) do\n  requires s >= 0 and s < 1048573 and j >= 0 and j < 1000\n  ensures result >= 0 and result < 1000000\n  return (s * 33 + s / 32 + j) % 1048573\nend\n\nrt_process Mixer, mailbox: 4, memory: 1.kb do\n  on {:sample, v: 0..1048572}, every: 1.ms, deadline: 1.ms do\n    act :out, mix(v, 7)\n  end\nend\n"
 },
 {
  "id": "motor",
  "title": "A motor with a limit",
  "win": 100000,
  "src": "# The motor accepts 0 to 255 and nothing else.\n# The compiler wants proof that it stays there.\n# Try it: write \"act :duty, power\" instead.\n\noutput :duty: 0..255, to: pin(4)\n\nrt_process Motor, mailbox: 4, memory: 1.kb do\n  state speed = 0\n  on {:measured, rpm: 0..6000}, every: 10.ms, deadline: 1.ms do\n    speed = rpm\n  end\n  on {:control, target: 0..6000}, every: 10.ms, deadline: 1.ms do\n    power = 128 + (target - speed) / 20\n    act :duty, max(0, min(255, power))\n  end\nend\n"
 },
 {
  "id": "timer",
  "title": "A timer",
  "win": 3000000,
  "src": "# A process can send itself a message later: a timer.\n# Here a light blinks three times after each button press,\n# without holding up anything else.\n\noutput :led, to: pin(15)\n\nrt_process Light, mailbox: 4, memory: 1.kb do\n  state left = 0\n  on {:button}, every: 1.s, deadline: 1.ms do\n    left = 6\n    send Light, {:flip} after 1.ms\n  end\n  on {:flip}, deadline: 1.ms do\n    if left > 0 do\n      left = left - 1\n      act :led, left % 2\n      send Light, {:flip} after 80.ms\n    end\n  end\nend\n"
 }
];
