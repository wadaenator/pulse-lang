// stormgen: the E4 storm for MicroPython, generated and timed in C.
// next() waits in C until the next message is due and returns it, so the replay costs MicroPython one call per
// message; it also records how late each message was handed over (ingestion lag), per step of the storm.
#include "py/runtime.h"
#include "py/objtuple.h"
#include "pico/time.h"
static const int RATE[6] = {1000, 3000, 5000, 7000, 10000, 15000}, MS[6] = {400, 400, 400, 400, 400, 400};
#define MAXS 17000
#define MAXT 600
static uint32_t x, sv[MAXS], tt[MAXT], tx[MAXT];
static int p, ns, nt; static int64_t t, end, step, nextTouch; static uint64_t t0;
static int64_t lagmax[6], lagsum[6]; static int lagn[6];
static uint32_t xs(void) { x ^= x << 13; x ^= x >> 17; x ^= x << 5; return x; }
static int64_t stepOf(int k) { return (2000000 + RATE[k]) / (2 * RATE[k]); }
static mp_obj_t sg_start(mp_obj_t delay) {
  x = 2463534242u; p = 0; t = 5000; end = t + MS[0] * 1000; step = stepOf(0); ns = nt = 0; nextTouch = 5000 + (xs() % 3000);
  for (int k = 0; k < 6; k++) { lagmax[k] = lagsum[k] = 0; lagn[k] = 0; }
  t0 = time_us_64() + mp_obj_get_int(delay); return mp_const_none; }
static mp_obj_t sg_now(void) { return mp_obj_new_int((mp_int_t)(int64_t)(time_us_64() - t0)); }
static void lag(int64_t due) { int64_t l = (int64_t)(time_us_64() - t0) - due; if (l > lagmax[p]) lagmax[p] = l; lagsum[p] += l; lagn[p]++; }
static mp_obj_t sg_next(void) {
  for (;;) {
    if (p >= 6) return mp_const_none;
    if (t >= end) { if (++p >= 6) return mp_const_none; end = t + MS[p] * 1000; step = stepOf(p); continue; }
    if (nextTouch <= t) { int64_t due = nextTouch; uint32_t v = xs() % 1000; nextTouch += 4000 + (xs() % 3000);
      if (nt < MAXT) { tt[nt] = (uint32_t)due; tx[nt] = v; nt++; }
      while ((int64_t)(time_us_64() - t0) < due) { } lag(due);
      mp_obj_t o[4] = { mp_obj_new_int(1), mp_obj_new_int(v), mp_obj_new_int(0), mp_obj_new_int((mp_int_t)due) }; return mp_obj_new_tuple(4, o); }
    int64_t due = t; uint32_t v = xs() % 1048573; int id = ns; if (ns < MAXS) sv[ns++] = v; t += step;
    while ((int64_t)(time_us_64() - t0) < due) { } lag(due);
    mp_obj_t o[4] = { mp_obj_new_int(0), mp_obj_new_int(id), mp_obj_new_int(v), mp_obj_new_int((mp_int_t)due) }; return mp_obj_new_tuple(4, o);
  } }
static mp_obj_t sg_counts(void) { mp_obj_t o[2] = { mp_obj_new_int(ns), mp_obj_new_int(nt) }; return mp_obj_new_tuple(2, o); }
static mp_obj_t sg_sample(mp_obj_t i) { return mp_obj_new_int(sv[mp_obj_get_int(i)]); }
static mp_obj_t sg_touch(mp_obj_t i) { int k = mp_obj_get_int(i); mp_obj_t o[2] = { mp_obj_new_int(tt[k]), mp_obj_new_int(tx[k]) }; return mp_obj_new_tuple(2, o); }
static mp_obj_t sg_lag(void) { mp_obj_t o[12]; for (int k = 0; k < 6; k++) { o[k] = mp_obj_new_int((mp_int_t)lagmax[k]); o[6 + k] = mp_obj_new_int(lagn[k] ? (mp_int_t)(lagsum[k] / lagn[k]) : 0); } return mp_obj_new_tuple(12, o); }
// arrival time and step of a sample id, and G, in C so the check after the run is quick
static mp_obj_t sg_arrival(mp_obj_t i) { int id = mp_obj_get_int(i); int64_t tt0 = 5000; int base = 0;
  for (int k = 0; k < 6; k++) { int64_t e = tt0 + MS[k] * 1000, st = stepOf(k), n = (e - tt0 + st - 1) / st;
    if (id < base + n) { mp_obj_t o[2] = { mp_obj_new_int((mp_int_t)(tt0 + (id - base) * st)), mp_obj_new_int(k) }; return mp_obj_new_tuple(2, o); }
    tt0 += n * st; base += (int)n; }
  mp_obj_t o[2] = { mp_obj_new_int(-1), mp_obj_new_int(5) }; return mp_obj_new_tuple(2, o); }
static mp_obj_t sg_G(mp_obj_t v_in, mp_obj_t w_in) { int32_t s = mp_obj_get_int(v_in), W = mp_obj_get_int(w_in); for (int32_t j = 0; j < W; j++) s = (s * 33 + s / 32 + j) % 1048573; return mp_obj_new_int(s % 1000); }
static MP_DEFINE_CONST_FUN_OBJ_1(sg_start_obj, sg_start);
static MP_DEFINE_CONST_FUN_OBJ_0(sg_now_obj, sg_now);
static MP_DEFINE_CONST_FUN_OBJ_0(sg_next_obj, sg_next);
static MP_DEFINE_CONST_FUN_OBJ_0(sg_counts_obj, sg_counts);
static MP_DEFINE_CONST_FUN_OBJ_1(sg_sample_obj, sg_sample);
static MP_DEFINE_CONST_FUN_OBJ_1(sg_touch_obj, sg_touch);
static MP_DEFINE_CONST_FUN_OBJ_0(sg_lag_obj, sg_lag);
static MP_DEFINE_CONST_FUN_OBJ_1(sg_arrival_obj, sg_arrival);
static MP_DEFINE_CONST_FUN_OBJ_2(sg_G_obj, sg_G);
static const mp_rom_map_elem_t sg_globals[] = {
  { MP_ROM_QSTR(MP_QSTR___name__), MP_ROM_QSTR(MP_QSTR_stormgen) },
  { MP_ROM_QSTR(MP_QSTR_start), MP_ROM_PTR(&sg_start_obj) }, { MP_ROM_QSTR(MP_QSTR_now), MP_ROM_PTR(&sg_now_obj) },
  { MP_ROM_QSTR(MP_QSTR_next), MP_ROM_PTR(&sg_next_obj) }, { MP_ROM_QSTR(MP_QSTR_counts), MP_ROM_PTR(&sg_counts_obj) },
  { MP_ROM_QSTR(MP_QSTR_sample), MP_ROM_PTR(&sg_sample_obj) }, { MP_ROM_QSTR(MP_QSTR_touch), MP_ROM_PTR(&sg_touch_obj) },
  { MP_ROM_QSTR(MP_QSTR_lag), MP_ROM_PTR(&sg_lag_obj) }, { MP_ROM_QSTR(MP_QSTR_arrival), MP_ROM_PTR(&sg_arrival_obj) },
  { MP_ROM_QSTR(MP_QSTR_G), MP_ROM_PTR(&sg_G_obj) },
};
static MP_DEFINE_CONST_DICT(sg_globals_dict, sg_globals);
const mp_obj_module_t stormgen_module = { .base = { &mp_type_module }, .globals = (mp_obj_dict_t *)&sg_globals_dict };
MP_REGISTER_MODULE(MP_QSTR_stormgen, stormgen_module);
