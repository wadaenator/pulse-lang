/* The inner loops under test. Each is compiled once to assembly; make_variants.py then places the same
   instructions at 8 offsets (0 to 14 bytes past a 16-byte boundary), in flash and in RAM. */
#include <stdint.h>
typedef int32_t i32;
static inline i32 p_div(i32 a, i32 b) { return b == 0 ? 0 : b == -1 ? (i32)(0u - (uint32_t)a) : a / b; }
static inline i32 p_mod(i32 a, i32 b) { return b == 0 || b == -1 ? 0 : a % b; }
static inline i32 p_shr(i32 a, i32 b) { return a >> (b & 31); }
#define FN __attribute__((noinline))
FN i32 k_div(i32 s, i32 n)   { (void)n; for (i32 k = 0; k < 1000; k++) s = p_mod(((s * 33) + p_div(s, 32)) + k, 1048573); return s; }
FN i32 k_shr(i32 s, i32 n)   { (void)n; for (i32 k = 0; k < 1000; k++) s = p_mod(((s * 33) + p_shr(s, 5)) + k, 1048573); return s; }
FN i32 k_bestc(i32 s0, i32 m) { uint32_t s = (uint32_t)s0, M = (uint32_t)m, j = 0;
#define R { uint32_t x = s * 33u + (s >> 5) + j; s = x - ((uint32_t)(((uint64_t)x * 67109057u) >> 32) >> 14) * M; j++; }
  while (j != 1000) { R R R R R R R R R R } return (i32)s; }
static inline i32 m3(i32 s, i32 j, i32 mm) { i32 x = s * 33 + p_shr(s, 5) + j, y = x + 3; return x - p_shr(y + p_shr(y, 20) * 3, 20) * mm; }
FN i32 k_bestp(i32 s, i32 m) { for (i32 i = 0; i < 100; i++) { i32 j = i * 10;
  s = m3(s, j, m); s = m3(s, j + 1, m); s = m3(s, j + 2, m); s = m3(s, j + 3, m); s = m3(s, j + 4, m);
  s = m3(s, j + 5, m); s = m3(s, j + 6, m); s = m3(s, j + 7, m); s = m3(s, j + 8, m); s = m3(s, j + 9, m); } return s; }
