# How the tasks work

Each task describes a small real-time controller. Your program receives **messages** and answers with **actions**.

- A message has a name (such as `button`) and up to three whole-number fields (such as `level`). The task lists every message, its fields, how often it can arrive, and the **response limit**: the longest time allowed between a message arriving and the actions it causes.
- An action has a name (such as `press`) and one whole-number value. The task lists the allowed actions.
- Time is counted in whole milliseconds since start-up. Messages never arrive in the same millisecond as each other.
- Program state starts as the task describes and lasts for the whole run.
- All numbers are integers. Where a task divides, the result is truncated toward zero (so -7 / 2 is -3).
- The tests replay a recorded run of 300 to 12,000 messages and compare every action you take, its value and its order with the correct answer. An action that comes too late fails the test.
- The program will later run on a 150 MHz microcontroller with a 1 ms tick. Keep each message's work small and bounded: no unbounded loops, no recursion, no memory allocation while running, nothing that waits.

To test a solution, run from your working folder:

    node /home/claude/llmbench/harness/run.js <task number> <language> <file>

for example `node /home/claude/llmbench/harness/run.js 01 python sol/01.py`. You have **5 test runs per task**. Each failed run tells you why it failed. A task that passed cannot be retried.
