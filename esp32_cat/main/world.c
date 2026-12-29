/* The garden, ported from world.js. The brain only sees sensor messages, exactly as in the simulation. */
#include <math.h>
#include <string.h>
#include "world.h"
#include "brain.h"

static const float SIZE[4] = { .55f, .22f, .8f, .3f };
#define MUSCLE 15
typedef struct { uint32_t s; } Rng;
static float rnd(Rng *r) { r->s += 0x6D2B79F5u; uint32_t t = r->s; t = (t ^ (t >> 15)) * (1u | t); t = (t + ((t ^ (t >> 7)) * (61u | t))) ^ t; return (float)((t ^ (t >> 14)) / 4294967296.0); }

static Rng R, N;
static WorldView W;
static int auto_threats = 1, next_mouse, next_threat, warn, seen, closest;
typedef struct { int a, at; int32_t v; } Todo;
static Todo todo[32]; static int n_todo;
static int h_loom, h_body, h_mouse, h_patch;

void world_on_act(int64_t t, int act, int32_t v) {
  if (n_todo < 32) todo[n_todo++] = (Todo){ act, (int)((t + 999) / 1000) + MUSCLE, v };
  if (act >= 1 && act <= 3 && warn) { W.last_react = (int)(t / 1000) - warn; warn = 0; }
}
static void post(int h, int32_t a0, int32_t a1, int32_t a2) { int32_t a[4] = { a0, a1, a2, 0 }; brain_post(h, a, (int64_t)W.ms * 1000); }

void world_revive(void) {
  int ms = W.ms;
  memset(&W, 0, sizeof W); W.ms = ms; W.lives = 9; W.energy = 100;
  W.cat = (Cat){ .dir = 1, .mode = SIT, .look = 25, .hurt = -9999 };
  next_mouse = ms + 1500; next_threat = ms + 1500; n_todo = 0; warn = 0;
}
void world_init(uint32_t seed) {
  R.s = seed; N.s = seed ^ 0x5bd1e995u; memset(&W, 0, sizeof W); world_revive();
  h_loom = brain_handler("Fear:loom"); h_body = brain_handler("Hunger:body"); h_mouse = brain_handler("Hunger:mouse"); h_patch = brain_handler("Eye:patch");
}
static Threat *add(int kind, int s) {
  if (W.n >= MAX_THREATS) return 0;
  Cat *c = &W.cat; Threat *t = &W.t[W.n++]; memset(t, 0, sizeof *t);
  t->kind = kind; t->s = s ? s : (rnd(&R) < .5f ? -1 : 1); t->born = W.ms; s = t->s;
  if (kind == HAWK) { t->x = c->x + s * 2.6f; t->y = 5.5f; t->v = 13 + rnd(&R) * 4; t->go = W.ms + 500; }
  if (kind == SNAKE) { t->base = c->x + s * (.75f + rnd(&R) * .5f); t->y = .12f; t->v = 3.2f + rnd(&R) * .8f; t->go = W.ms + 500 + (int)(rnd(&R) * 500); t->x = t->base; }
  if (kind == DOG) { t->x = c->x + s * 9; t->y = .4f; t->v = 7.5f + rnd(&R) * 2; t->go = W.ms; }
  if (kind == POT) { t->x = c->x + (rnd(&R) - .5f) * .3f; t->y = 4.2f; t->v = 0; t->go = W.ms + 300; }
  return t;
}
void world_throw(int kind, int side) { add(kind, side); }

static void act(Todo *d) {
  Cat *c = &W.cat; int free = c->mode == SIT || c->mode == WALK, up = c->mode == FENCE, v = d->v, sg = v > 0 ? 1 : v < 0 ? -1 : 1;
  switch (d->a) {
    case 5: c->look = v; break;
    case 0: if (free) { c->mode = WALK; c->dir = sg; c->until = W.ms + 120; } break;
    case 1: if (free || up) { c->high = up; c->mode = DASH; c->dir = sg; c->until = W.ms + 200; } break;
    case 2: if (free) { c->mode = JUMP; c->vy = 4.4f; c->vx = 0; } break;
    case 3: if (free) { c->mode = CLIMB; c->t0 = W.ms; } break;
    case 4: if (free) { c->mode = JUMP; c->vy = 1.7f; c->dir = sg; c->vx = c->dir * 2.4f; c->pounce = 1; } break;
  }
}

void world_step(void) {
  if (W.dead) return;
  const float dt = .001f; Cat *c = &W.cat; int ms = ++W.ms;
  brain_advance((int64_t)ms * 1000);
  for (int i = 0; i < n_todo; i++) if (todo[i].at <= ms) { act(&todo[i]); todo[i--] = todo[--n_todo]; }
  if (c->mode == WALK) { c->x += c->dir * 1.5f * dt; if (ms > c->until) c->mode = SIT; }
  else if (c->mode == DASH) { c->x += c->dir * 6.5f * dt; if (ms > c->until) c->mode = c->high ? FENCE : SIT; }
  else if (c->mode == JUMP) { c->vy -= 9.81f * dt; c->y += c->vy * dt; c->x += c->vx * dt; if (c->y <= 0 && c->vy < 0) { c->y = 0; c->vx = 0; c->pounce = 0; c->mode = SIT; } }
  else if (c->mode == CLIMB) { float p = fminf(1, (ms - c->t0) / 190.f); c->y = 1.25f * (1 - (1 - p) * (1 - p)); if (p >= 1) { c->mode = FENCE; c->until = ms + 1000; } }
  else if (c->mode == FENCE && ms > c->until) { c->mode = JUMP; c->vy = 0; c->vx = 0; }
  int have = 0, top = 0; int32_t sense[3] = { 0 };
  for (int i = 0; i < W.n; i++) {
    Threat *t = &W.t[i]; float dx = c->x - t->x, cy = c->y + .2f; int vis = 0;
    if (ms >= t->go && !t->done) {
      if (t->kind == HAWK) { if (!t->lock) { float ty = cy - t->y, L = hypotf(dx, ty); if (L == 0) L = 1; t->ux = dx / L; t->uy = ty / L; if (L < 1.3f) t->lock = 1; } if (t->y < .25f || t->up) { t->up = 1; t->uy = fminf(.8f, t->uy + dt * 6); } t->x += t->ux * t->v * dt; t->y += t->uy * t->v * dt; vis = !t->up; if (t->up && t->y > 5) t->done = 1; }
      if (t->kind == SNAKE) { float out = fabsf(t->x - t->base); if (!t->back) { t->x -= t->s * t->v * dt; vis = 1; if (out > 1.5f) t->back = 1; } else { t->x += t->s * 1.5f * dt; if (out < .03f) t->done = 1; } }
      if (t->kind == DOG) { t->x -= t->s * t->v * dt; vis = (dx > 0 ? 1 : dx < 0 ? -1 : 0) == -t->s; if (dx * t->s > 8) t->done = 1; }
      if (t->kind == POT) { t->v += 9.81f * dt; t->y -= t->v * dt; vis = 1; if (t->y < .1f) { t->y = .1f; t->done = 1; t->broken = ms; } }
      float w = t->kind == DOG ? .52f : .34f, h = t->kind == DOG ? .5f : t->kind == SNAKE ? .3f : .36f;
      if (!t->hit && !t->back && !t->up && fabsf(c->x - t->x) < w && fabsf(cy - t->y) < h) { t->hit = 1; if (ms - c->hurt > 600) { c->hurt = ms; if (--W.lives <= 0) W.dead = 1; } }
    }
    if (vis) { float d = fmaxf(.15f, hypotf(dx, cy - t->y)); int rate = (int)lroundf(SIZE[t->kind] * t->v / (d * d) * 100);
      if (rate > top) { top = rate; closest = t->born * 8 + t->kind; int above = t->y - cy > .5f; have = 1;
        sense[0] = above ? ((t->x < c->x || (t->x == c->x && t->s < 0)) ? 2 : 3) : (t->x < c->x ? 0 : 1); sense[1] = rate < 2000 ? rate : 2000; sense[2] = (int)lroundf(SIZE[t->kind] * 100); } }
    if (t->done && !t->counted) { t->counted = 1; W.met++; if (!t->hit) W.dodged++; }
  }
  int k = 0; for (int i = 0; i < W.n; i++) { Threat *t = &W.t[i]; if (!t->done || (t->broken && ms - t->broken < 900)) W.t[k++] = *t; } W.n = k;
  if (auto_threats && ms >= next_threat) { add((int)(rnd(&R) * 4) & 3, 0); next_threat = ms + (int)fmaxf(1300, 2600 - ms / 60.f) + (int)(rnd(&R) * 1400); if (next_threat - ms > 4000) next_threat = ms + 4000; }
  if (!W.mouse.on && ms >= next_mouse) W.mouse = (Mouse){ 1, c->x + (rnd(&R) < .5f ? -1 : 1) * (2 + rnd(&R) * 2), 1, 0 };
  Mouse *m = &W.mouse;
  if (m->on) { if (ms > m->turn) { m->dir = rnd(&R) < .5f ? -1 : 1; m->turn = ms + 300 + (int)(rnd(&R) * 900); } m->x += m->dir * .5f * dt;
    if (fabsf(m->x - c->x) > 7) m->on = 0;
    else if (c->pounce && fabsf(m->x - c->x) < .28f && c->y < .25f) { m->on = 0; W.mice++; W.energy = fminf(100, W.energy + 30); next_mouse = ms + 2000 + (int)(rnd(&R) * 3000); } }
  W.energy -= 1.8f * dt; if (W.energy <= 0) { if (--W.lives <= 0) W.dead = 1; W.energy = 40; }
  if (ms % 4 == 0) {
    if (!have) warn = 0; else if (sense[1] > 75 && !warn && seen != closest) { warn = ms; seen = closest; }
    int32_t s0 = have ? sense[0] : (int)(rnd(&N) * 4) & 3, s1 = have ? sense[1] : 0, s2 = have ? sense[2] : 20;
    int32_t level = s1 + (int)lroundf((rnd(&N) - .5f) * 30); if (level < 0) level = 0; if (rnd(&N) < .02f) level += 90;
    post(h_loom, s0, level, s2);
  }
  if (ms % 100 == 0) post(h_body, (int)lroundf(W.energy), 0, 0);
  if (ms % 20 == 0 && m->on) post(h_mouse, (int)lroundf((m->x - c->x) * 100), 0, 0);
  if (ms % 200 == 0) for (int i = 0; i < 50; i++) { float x = c->x + (i - 24.5f) * .24f; int l = 100 + (int)lroundf(rnd(&N) * 8); if (m->on && fabsf(m->x - x) < .12f) l += 60; for (int j = 0; j < W.n; j++) if (fabsf(W.t[j].x - x) < .3f) l += 90; post(h_patch, i, l, 0); }
}
void world_view(WorldView *v) { *v = W; }
