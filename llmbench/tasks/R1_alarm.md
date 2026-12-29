# Task R1: Pressure alarm that ignores glitches

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `pressure` | `p` | pressure 0 to 1000, one reading every 1 ms; the sensor sometimes glitches for one or two readings | 10 ms |

## Actions

`alarm`

## Behaviour

The alarm starts off. Your program must meet all of these requirements; how it does so is up to you.
1. Whenever 5 consecutive readings are above 800 while the alarm is off, switch it on (action alarm, value 1) no later than 10 ms after the 5th of those readings.
2. Only switch it on when the last 3 readings received were all above 800.
3. Whenever 20 consecutive readings are below 700 while the alarm is on, switch it off (action alarm, value 0) no later than 10 ms after the 20th of those readings.
4. Only switch it off when the last 3 readings received were all below 700.
5. The actions must alternate, starting with alarm 1: never send the same value twice in a row.
