# Task R4: Serial packet parser

## Messages

| Message | Fields | Arrives | Response limit |
| --- | --- | --- | --- |
| `byte` | `b` | one received byte, 0 to 255, every 1 ms | 5 ms |

## Actions

`packet`, `bad`

## Behaviour

Bytes arrive from a noisy serial line. A packet is: the start byte 255, a length byte L, L data bytes, and a checksum byte equal to the sum of the data bytes mod 255. Data, length and checksum bytes are never 255.
- Bytes before the first start byte, or between packets, are ignored.
- A valid length is 1 to 16. If the length byte is 0 or above 16, do the action bad with value 0 and ignore bytes until the next start byte.
- When the checksum byte arrives: if it is right, do the action packet with the sum of the data bytes (not mod 255); if it is wrong, do the action bad with value L.
- A start byte always begins a new packet, even in the middle of one; the unfinished packet is dropped without any action.
Each action must come within 5 ms of the byte that completes it.
