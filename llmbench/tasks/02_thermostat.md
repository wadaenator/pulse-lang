# Task 02: Thermostat with hysteresis

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `temp` | `tenths` | temperature in tenths of a degree, every 100 ms | 50 ms |

## Actions

`heater`

## Behaviour

The heater starts off. On each temperature reading: if the heater is off and the reading is below 195, switch it on (action heater, value 1); if it is on and the reading is above 205, switch it off (action heater, value 0). Otherwise do nothing.
