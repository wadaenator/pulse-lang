#pragma once
#include <stdint.h>
/* The Pet program (generated from pet.pulse) on core 1, with its devices. Times in microseconds. */
void pet_hal_init(void);
void pet_hal_poll(int64_t now);
void brain_advance(int64_t t);
int brain_handlers(void);
const char *brain_name(int h);
long brain_late(void);
long brain_dropped(void);
int pet_outputs(void);
const char *pet_output_name(int a);
extern volatile uint32_t brain_max_cycles[8], brain_runs[8], brain_max_resp_us[8];
extern volatile int32_t pet_out[];
extern volatile uint32_t intake_max_cycles, react_last_us, react_max_us, react_n;
extern volatile int pet_touch_down, pet_touch_x, pet_touch_y;
