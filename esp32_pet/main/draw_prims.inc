/* Drawing the garden into one band of the screen; plain C, shared with the host preview (host_preview.c). */
/* ---------- drawing into one band of 320 x BAND pixels ---------- */
static uint16_t *buf[2], *px; static int by0;
#define RGB(r, g, b) (uint16_t)((((r) & 0xF8) << 8) | (((g) & 0xFC) << 3) | ((b) >> 3))
static inline uint16_t sw(uint16_t c) { return (c >> 8) | (c << 8); }
static void rect(int x, int y, int w, int h, uint16_t c) {
  int x0 = x < 0 ? 0 : x, x1 = x + w > W ? W : x + w, y0 = y < by0 ? by0 : y, y1 = y + h > by0 + BAND ? by0 + BAND : y + h; c = sw(c);
  for (int yy = y0; yy < y1; yy++) { uint16_t *p = px + (yy - by0) * W; for (int xx = x0; xx < x1; xx++) p[xx] = c; }
}
static void ellipse(float cx, float cy, float rx, float ry, uint16_t c) {
  if (rx < .5f || ry < .5f) return; int y0 = (int)(cy - ry), y1 = (int)(cy + ry) + 1; if (y0 < by0) y0 = by0; if (y1 > by0 + BAND) y1 = by0 + BAND; c = sw(c);
  for (int y = y0; y < y1; y++) { float u = (y + .5f - cy) / ry; if (u * u > 1) continue; float hw = rx * sqrtf(1 - u * u); int a = (int)(cx - hw + .5f), b = (int)(cx + hw + .5f); if (a < 0) a = 0; if (b > W) b = W; uint16_t *p = px + (y - by0) * W; for (int x = a; x < b; x++) p[x] = c; }
}
static void tri(float x0, float y0, float x1, float y1, float x2, float y2, uint16_t c) {
  float mnY = fminf(y0, fminf(y1, y2)), mxY = fmaxf(y0, fmaxf(y1, y2)); int ya = (int)mnY, yb = (int)mxY + 1; if (ya < by0) ya = by0; if (yb > by0 + BAND) yb = by0 + BAND; c = sw(c);
  for (int y = ya; y < yb; y++) { float yy = y + .5f, xs[3]; int n = 0; float P[3][2] = { { x0, y0 }, { x1, y1 }, { x2, y2 } };
    for (int i = 0; i < 3; i++) { float *p = P[i], *q = P[(i + 1) % 3]; if ((p[1] <= yy && q[1] > yy) || (q[1] <= yy && p[1] > yy)) xs[n++] = p[0] + (yy - p[1]) * (q[0] - p[0]) / (q[1] - p[1]); }
    if (n < 2) continue; float a = fminf(xs[0], xs[1]), b = fmaxf(xs[0], xs[1]); int ia = (int)(a + .5f), ib = (int)(b + .5f); if (ia < 0) ia = 0; if (ib > W) ib = W; uint16_t *p = px + (y - by0) * W; for (int x = ia; x < ib; x++) p[x] = c; }
}
/* 3x5 font, drawn at 2x */
static const uint16_t F[] = {
  ['0'] = 075557, ['1'] = 026227, ['2'] = 071747, ['3'] = 071717, ['4'] = 055711, ['5'] = 074717, ['6'] = 074757, ['7'] = 071222, ['8'] = 075757, ['9'] = 075717,
  ['A'] = 025755, ['B'] = 065656, ['C'] = 034443, ['D'] = 065556, ['E'] = 074647, ['F'] = 074644, ['G'] = 034553, ['H'] = 055755, ['I'] = 072227, ['J'] = 011152,
  ['K'] = 055655, ['L'] = 044447, ['M'] = 057755, ['N'] = 065555, ['O'] = 025552, ['P'] = 065644, ['Q'] = 025563, ['R'] = 065655, ['S'] = 034216, ['T'] = 072222,
  ['U'] = 055557, ['V'] = 055552, ['W'] = 055775, ['X'] = 055255, ['Y'] = 055222, ['Z'] = 071247, [':'] = 002020, ['/'] = 011244, ['.'] = 000002, ['-'] = 000700, ['%'] = 051245 };
static void text(int x, int y, const char *s, uint16_t c) {
  for (; *s; s++, x += 8) { unsigned ch = (unsigned char)*s; if (ch >= sizeof F / sizeof F[0]) continue; uint16_t g = F[ch];
    for (int r = 0; r < 5; r++) for (int k = 0; k < 3; k++) if (g >> ((4 - r) * 3 + (2 - k)) & 1) rect(x + k * 2, y + r * 2, 2, 2, c); }
}

