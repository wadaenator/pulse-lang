/* Pulse runtime for C99: fixed memory, no allocation, earliest deadline first. */
#include <stdint.h>
typedef int32_t i32;
typedef struct { i32 v, last, fired; } Neuron;
typedef struct { void (*run)(const i32 *); void (*late)(const i32 *); int pid; i32 deadline, steps; const char *name; int core; } Handler;
typedef struct { int64_t t, due; uint32_t seq; i32 a[4]; int h; } Msg;
extern const Handler table[N_HANDLER];
extern const int box_size[N_PROC];
static i32 NOW, S;
static struct { int act, h; i32 a[4]; int32_t d; } outbox[MAX_OUT];
static int n_out;
static inline i32 p_abs(i32 a) { return a < 0 ? (i32)(0u - (uint32_t)a) : a; }
static inline i32 p_min(i32 a, i32 b) { return a < b ? a : b; }
static inline i32 p_max(i32 a, i32 b) { return a > b ? a : b; }
static inline i32 p_div(i32 a, i32 b) { return b == 0 ? 0 : b == -1 ? (i32)(0u - (uint32_t)a) : a / b; }
static inline i32 p_mod(i32 a, i32 b) { return b == 0 || b == -1 ? 0 : a % b; }
/* x / c and x % c without a divide, for 0 <= x within the range the compiler proved: q = (x * K) >> (32 + s).
   c goes through a register the C compiler cannot see through, so that it uses one multiply-subtract. */
static inline i32 p_qdiv(i32 x, uint32_t K, int s) { return (i32)((uint32_t)(((uint64_t)(uint32_t)x * K) >> 32) >> s); }
#if defined(__GNUC__) && (defined(__arm__) || defined(__riscv) || defined(__xtensa__))
static inline i32 p_qmod(i32 x, uint32_t K, int s, i32 c) { __asm__("" : "+r"(c)); return x - p_qdiv(x, K, s) * c; }
#else
static inline i32 p_qmod(i32 x, uint32_t K, int s, i32 c) { return x - p_qdiv(x, K, s) * c; }
#endif
static inline i32 clampi(i32 i, i32 n) { return i < 0 ? 0 : i >= n ? n - 1 : i; }
static inline void p_send(int h, i32 a, i32 b, i32 c, i32 d) { outbox[n_out].act = -1; outbox[n_out].h = h; outbox[n_out].a[0] = a; outbox[n_out].a[1] = b; outbox[n_out].a[2] = c; outbox[n_out].a[3] = d; n_out++; }
static inline void p_act(int act, i32 a) { outbox[n_out].act = act; outbox[n_out].a[0] = a; n_out++; }
/* send ... after d microseconds: act -2 marks a delayed message */
static inline void p_send_after(int h, int32_t d, i32 a, i32 b, i32 c, i32 e) { p_send(h, a, b, c, e); outbox[n_out - 1].act = -2; outbox[n_out - 1].d = d; }
static inline i32 p_shl(i32 a, i32 b) { return (i32)((uint32_t)a << (b & 31)); }
static inline i32 p_shr(i32 a, i32 b) { return a >> (b & 31); }
static inline int neuron(Neuron *n, i32 in, i32 leak, i32 threshold, i32 rest) {
  if (NOW - n->fired < rest) return 0;
  i32 dt = NOW - n->last, p = leak, v = n->v;
  if (dt > 63) v = 0; else for (int b = 0; b < 6; b++) { if (dt >> b & 1) v = (v * p) >> 8; p = (p * p) >> 8; }
  v += in; n->v = v < 0 ? 0 : v; n->last = NOW;
  if (n->v < threshold) return 0;
  n->v = 0; n->fired = NOW; return 1;
}
#if defined(N_CORES) && N_CORES == 2
/* Handlers on core 1 use their own copies, so the two cores never share NOW, the step counter or the outbox. */
static i32 NOW1, S1;
static struct { int act, h; i32 a[4]; int32_t d; } outbox1[MAX_OUT];
static int n_out1;
static inline void p_send1(int h, i32 a, i32 b, i32 c, i32 d) { outbox1[n_out1].act = -1; outbox1[n_out1].h = h; outbox1[n_out1].a[0] = a; outbox1[n_out1].a[1] = b; outbox1[n_out1].a[2] = c; outbox1[n_out1].a[3] = d; n_out1++; }
static inline void p_act1(int act, i32 a) { outbox1[n_out1].act = act; outbox1[n_out1].a[0] = a; n_out1++; }
static inline void p_send_after1(int h, int32_t d, i32 a, i32 b, i32 c, i32 e) { p_send1(h, a, b, c, e); outbox1[n_out1 - 1].act = -2; outbox1[n_out1 - 1].d = d; }
static inline int neuron1(Neuron *n, i32 in, i32 leak, i32 threshold, i32 rest) {
  if (NOW1 - n->fired < rest) return 0;
  i32 dt = NOW1 - n->last, p = leak, v = n->v;
  if (dt > 63) v = 0; else for (int b = 0; b < 6; b++) { if (dt >> b & 1) v = (v * p) >> 8; p = (p * p) >> 8; }
  v += in; n->v = v < 0 ? 0 : v; n->last = NOW1;
  if (n->v < threshold) return 0;
  n->v = 0; n->fired = NOW1; return 1;
}
#endif

