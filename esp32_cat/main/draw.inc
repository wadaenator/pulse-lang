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

/* ---------- the scene ---------- */
static const float S = H / 4.3f;               /* pixels per metre */
static const float GY = H - (H / 4.3f) * .55f;  /* ground line */
static uint16_t sky[H]; static short hill1[W], hill2[W];
static float cam;
static float hashf(int n) { float s = sinf(n * 127.1f) * 43758.5f; return s - floorf(s); }
static float X(float x) { return (x - cam) * S; }
static float Y(float y) { return GY - y * S; }
static WorldView v;

static void draw_cat(const Cat *c, int ms) {
  if (ms - c->hurt < 600 && (ms / 70) % 2) return;
  float x = X(c->x), y = Y(c->y), d = (float)c->dir; uint16_t ink = RGB(36, 18, 41), eye = RGB(255, 217, 90);
  int sit = c->mode == SIT || c->mode == FENCE;
  if (sit) {
    for (int i = 0; i < 5; i++) ellipse(x - d * (.22f + i * .04f) * S, y - (.05f + i * .06f) * S, .035f * S, .035f * S, ink);   /* tail */
    ellipse(x - d * .03f * S, y - .2f * S, .2f * S, .22f * S, ink);
    float hx = x + d * .1f * S, hy = y - .5f * S; ellipse(hx, hy, .13f * S, .11f * S, ink);
    tri(hx - .12f * S, hy - .02f * S, hx - .1f * S, hy - .2f * S, hx - .01f * S, hy - .09f * S, ink); tri(hx + .12f * S, hy - .02f * S, hx + .1f * S, hy - .2f * S, hx + .01f * S, hy - .09f * S, ink);
    ellipse(hx - .035f * S, hy - .01f * S, .03f * S, .025f * S, eye); ellipse(hx + .055f * S, hy - .01f * S, .03f * S, .025f * S, eye);
  } else {
    float sv = (c->mode == WALK || c->mode == DASH) ? sinf(ms / (c->mode == DASH ? 28.f : 75.f)) : 0;
    for (int i = 0; i < 5; i++) ellipse(x - d * (.28f + i * .07f) * S, y - (.28f + i * .04f) * S, .035f * S, .035f * S, ink);
    for (int k = 0; k < 4; k++) { float lx = x + d * (k < 2 ? -.18f + k * .05f : .12f + (k - 2) * .05f) * S + ((k & 1) ? -1 : 1) * sv * .1f * S; rect((int)lx - 2, (int)(y - .22f * S), 4, (int)(.2f * S), ink); }
    ellipse(x, y - .25f * S, .3f * S, .12f * S, ink);
    float hx = x + d * .33f * S, hy = y - .37f * S; ellipse(hx, hy, .13f * S, .11f * S, ink);
    tri(hx - .12f * S, hy - .02f * S, hx - .1f * S, hy - .2f * S, hx - .01f * S, hy - .09f * S, ink); tri(hx + .12f * S, hy - .02f * S, hx + .1f * S, hy - .2f * S, hx + .01f * S, hy - .09f * S, ink);
    ellipse(hx + d * .02f * S, hy - .01f * S, .03f * S, .025f * S, eye); ellipse(hx + d * .09f * S, hy - .01f * S, .028f * S, .025f * S, eye);
  }
}
static void draw_threat(const Threat *t, int ms) {
  float x = X(t->x), y = Y(t->y), d = -(float)t->s;
  if (t->kind == HAWK) { float f = sinf(ms / 50.f) * .15f; uint16_t br = RGB(138, 75, 56);
    tri(x, y, x - d * .5f * S, y - (.35f + f) * S, x - d * .2f * S, y + .05f * S, RGB(90, 47, 42));
    ellipse(x, y + .02f * S, .24f * S, .1f * S, br); ellipse(x + d * .24f * S, y - .02f * S, .09f * S, .08f * S, br);
    tri(x + d * .31f * S, y - .04f * S, x + d * .4f * S, y, x + d * .3f * S, y + .03f * S, RGB(255, 196, 77)); }
  if (t->kind == DOG) { uint16_t br = RGB(192, 118, 63); float w = sinf(ms / 32.f);
    for (int k = 0; k < 4; k++) { float lx = x + d * (-.3f + k * .17f) * S + ((k & 1) ? -1 : 1) * w * .08f * S; rect((int)lx - 3, (int)(y + 0 * S - .05f * S), 6, (int)(.38f * S), RGB(107, 58, 34)); }
    ellipse(x, y - .04f * S, .44f * S, .17f * S, br); ellipse(x + d * .46f * S, y - .22f * S, .17f * S, .14f * S, br); ellipse(x + d * .6f * S, y - .16f * S, .13f * S, .07f * S, RGB(224, 164, 105)); }
  if (t->kind == SNAKE) { float out = fabsf(t->x - t->base); for (int i = 0; i <= 20; i++) { float u = i / 20.f, sx = x - d * (out + .3f) * u * S, sy = y + sinf(u * 9 + ms / 90.f) * .05f * S; ellipse(sx, sy, .05f * S, .05f * S, RGB(139, 31, 75)); } ellipse(x + d * .05f * S, y, .09f * S, .055f * S, RGB(165, 42, 85)); }
  if (t->kind == POT) { if (t->broken) { for (int i = 0; i < 6; i++) rect((int)(x + (i - 3) * .09f * S), (int)(y - .03f * S), (int)(.06f * S), (int)(.05f * S), RGB(197, 90, 54)); }
    else { ellipse(x, y - .3f * S, .08f * S, .13f * S, RGB(63, 138, 86)); ellipse(x, y - .38f * S, .07f * S, .06f * S, RGB(224, 72, 106)); tri(x - .15f * S, y - .12f * S, x + .15f * S, y - .12f * S, x, y + .16f * S, RGB(197, 90, 54)); rect((int)(x - .17f * S), (int)(y - .17f * S), (int)(.34f * S), (int)(.08f * S), RGB(224, 122, 76)); } }
}
static char hud1[48], hud2[48];
static void draw_band(void) {
  for (int y = by0; y < by0 + BAND; y++) { uint16_t c = sw(sky[y]); uint16_t *p = px + (y - by0) * W; for (int x = 0; x < W; x++) p[x] = c; }
  ellipse(W * .2f, GY - S * 2.2f, S * .42f, S * .42f, RGB(255, 240, 196));
  uint16_t h1 = sw(RGB(201, 138, 143)), h2 = sw(RGB(127, 111, 134));
  for (int x = 0; x < W; x++) { for (int y = hill1[x] > by0 ? hill1[x] : by0; y < by0 + BAND && y < GY; y++) px[(y - by0) * W + x] = h1; for (int y = hill2[x] > by0 ? hill2[x] : by0; y < by0 + BAND && y < GY; y++) px[(y - by0) * W + x] = h2; }
  /* trees */
  float o = cam * .55f; for (int i = (int)floorf(o / 2.4f) - 1; i < (o + W / S) / 2.4f + 1; i++) { float x = (i * 2.4f + hashf(i) * 1.1f - o) * S, h = 1.7f + hashf(i + 9) * .8f;
    rect((int)(x - S * .05f), (int)(GY - h * S), (int)(S * .1f), (int)(h * S), RGB(74, 51, 71)); ellipse(x, GY - h * S, S * .62f, S * .55f, RGB(47, 106, 94)); ellipse(x - S * .18f, GY - (h + .14f) * S, S * .36f, S * .28f, RGB(95, 154, 116)); }
  /* fence: the cat's refuge, top at 1.25 m */
  float p = .34f; for (int i = (int)floorf(cam / p) - 1; i < (cam + W / S) / p + 1; i++) { float x = (i * p - cam) * S; uint16_t c = ((i % 3) + 3) % 3 == 0 ? RGB(165, 84, 60) : ((i % 3) + 3) % 3 == 1 ? RGB(153, 75, 55) : RGB(173, 92, 65); rect((int)x, (int)(GY - 1.25f * S), (int)(p * S * .92f), (int)(1.25f * S) + 1, c); }
  rect(0, (int)(GY - 1.29f * S), W, (int)(S * .07f), RGB(227, 154, 104));
  rect(0, (int)GY - 2, W, H, RGB(63, 122, 79)); rect(0, (int)GY - 2, W, 4, RGB(127, 176, 96)); rect(0, (int)(GY + S * .35f), W, H, RGB(46, 95, 69));
  if (v.mouse.on) { float mx = X(v.mouse.x); ellipse(mx, GY - .05f * S, .09f * S, .05f * S, RGB(150, 140, 150)); ellipse(mx + v.mouse.dir * .08f * S, GY - .07f * S, .04f * S, .035f * S, RGB(170, 160, 170)); rect((int)(mx - v.mouse.dir * .2f * S), (int)(GY - .03f * S), (int)(.12f * S), 1, RGB(220, 150, 170)); }
  for (int i = 0; i < v.n; i++) draw_threat(&v.t[i], v.ms);
  draw_cat(&v.cat, v.ms);
  text(4, 4, hud1, RGB(36, 18, 41));
  text(4, H - 14, hud2, RGB(230, 240, 220));
  if (v.dead) { rect(40, 90, 240, 50, RGB(36, 18, 41)); text(76, 100, "NINE LIVES USED", RGB(255, 217, 90)); text(76, 120, "TAP TO START AGAIN", RGB(230, 230, 230)); }
}

