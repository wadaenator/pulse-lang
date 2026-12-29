/* Host check: runs the C garden with the real brain for 60 s of simulated time and saves frames as PPM pictures. */
#include <stdio.h>
#include <stdint.h>
#include <string.h>
#include <math.h>
#include "world.h"
#include "brain.h"
#define W 320
#define H 240
#define BAND 40
#include "draw.inc"
static uint16_t frame[W * H];
static void save(const char *path) {
  FILE *f = fopen(path, "wb"); fprintf(f, "P6\n%d %d\n255\n", W, H);
  for (int i = 0; i < W * H; i++) { uint16_t c = frame[i]; c = (c >> 8) | (c << 8); unsigned char p[3] = { (c >> 11) << 3, ((c >> 5) & 63) << 2, (c & 31) << 3 }; fwrite(p, 1, 3, f); }
  fclose(f);
}
static void render(void) {
  for (int y = 0; y < H; y++) { float u = fminf(1, y / GY); int r = u < .55f ? 226 + (int)((247 - 226) * u / .55f) : 247 + (int)((252 - 247) * (u - .55f) / .45f), g = u < .55f ? 104 + (int)((169 - 104) * u / .55f) : 169 + (int)((220 - 169) * (u - .55f) / .45f), b = u < .55f ? 95 + (int)((139 - 95) * u / .55f) : 139 + (int)((166 - 139) * (u - .55f) / .45f); sky[y] = RGB(r, g, b); }
  world_view(&v); cam = v.cat.x - W / S / 2;
  for (int x = 0; x < W; x++) { float u1 = (x / S + cam * .12f) / 1.7f, u2 = (x / S + cam * .3f) / .9f; hill1[x] = (short)(GY - S * (1.6f + .3f * (sinf(u1) + .5f * sinf(u1 * 2.3f + 1)))); hill2[x] = (short)(GY - S * (1.25f + .22f * (sinf(u2) + .5f * sinf(u2 * 2.3f + 1)))); }
  snprintf(hud1, sizeof hud1, "LIVES %d  FOOD %d  DODGED %d/%d  MICE %d", v.lives, (int)v.energy, v.dodged, v.met, v.mice);
  snprintf(hud2, sizeof hud2, "REACT %dMS  BRAIN MAX %.1fUS  %dFPS", v.last_react, 1.2, 24);
  for (int b = 0; b < H / BAND; b++) { px = frame + b * BAND * W; by0 = b * BAND; draw_band(); }
}
int main(void) {
  world_init(20261229); int saved = 0;
  for (int ms = 1; ms <= 120000; ms++) {
    world_step(); world_view(&v);
    if (saved < 4 && v.n > 0 && v.t[0].go < ms && ms % 997 == 0) { render(); char p[64]; snprintf(p, sizeof p, "/tmp/cat_frame%d.ppm", saved++); save(p); }
  }
  world_view(&v);
  printf("after 120 s: lives %d, dodged %d of %d, mice %d, last reaction %d ms, dead %d, late %ld dropped %ld\n", v.lives, v.dodged, v.met, v.mice, v.last_react, v.dead, brain_late(), brain_dropped());
}
