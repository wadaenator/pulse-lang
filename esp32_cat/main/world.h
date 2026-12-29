#pragma once
#include <stdint.h>
/* The garden from world.js, in C. Metres and milliseconds; physics in 1 ms steps. */
enum { HAWK, SNAKE, DOG, POT };
enum { SIT, WALK, DASH, JUMP, CLIMB, FENCE };
typedef struct { int kind, s, born, go, hit, done, counted, lock, up, back, broken; float x, y, v, base, ux, uy; } Threat;
typedef struct { float x, y, vy, vx; int dir, mode, until, look, hurt, t0, high, pounce; } Cat;
typedef struct { int on; float x; int dir, turn; } Mouse;
#define MAX_THREATS 12
typedef struct {
  int ms, lives, dead, met, dodged, mice, last_react, spike_ms;
  float energy;
  Cat cat; Mouse mouse; Threat t[MAX_THREATS]; int n;
} WorldView;
void world_init(uint32_t seed);
void world_revive(void);
void world_step(void);
void world_throw(int kind, int side);   /* side: -1 from the left, +1 from the right, 0 above the cat */
void world_view(WorldView *v);          /* copy of what the screen needs */
