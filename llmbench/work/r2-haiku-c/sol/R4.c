#include "bench.h"

/* Serial packet parser. */
enum { IDLE, LEN, DATA, CSUM };

static int state = IDLE;
static int32_t len = 0;     /* declared length L */
static int32_t got = 0;     /* data bytes received so far */
static int32_t sum = 0;     /* sum of data bytes */

void handle(int msg, const int32_t *a, int32_t now) {
    (void)now;
    if (msg != MSG_BYTE) return;
    int32_t b = a[0];

    if (b == 255) {                 /* a start byte always begins a new packet */
        state = LEN;
        return;
    }

    switch (state) {
    case IDLE:
        break;                      /* ignore bytes outside packets */

    case LEN:
        if (b == 0 || b > 16) {
            act(ACT_BAD, 0);
            state = IDLE;           /* ignore until the next start byte */
        } else {
            len = b;
            got = 0;
            sum = 0;
            state = DATA;
        }
        break;

    case DATA:
        sum += b;
        got++;
        if (got == len) state = CSUM;
        break;

    case CSUM:
        if (b == sum % 255) {
            act(ACT_PACKET, sum);
        } else {
            act(ACT_BAD, len);
        }
        state = IDLE;
        break;
    }
}
