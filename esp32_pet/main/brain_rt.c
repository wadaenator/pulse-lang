/* Runs from IRAM (linker.lf): the generated Pet program, the scheduler in real-time mode, and the device layer.
   Inputs are read by pet_hal_poll() on core 1 at their declared intervals; acts drive pins, the speaker and the screen. */
#include <string.h>
#include "esp_cpu.h"
#include "esp_timer.h"
#include "driver/gpio.h"
#include "driver/ledc.h"
#include "esp_adc/adc_oneshot.h"
#include "pet.h"
#include "brain.gen.c"
volatile uint32_t brain_max_cycles[8], brain_runs[8], brain_max_resp_us[8];   /* resp: from the message's arrival to the end of its handler */
volatile int32_t pet_out[N_OUTPUT];            /* last value of every act, for the screen */
volatile uint32_t intake_max_cycles, react_last_us, react_max_us, react_n;
volatile int pet_touch_down, pet_touch_x, pet_touch_y;   /* written by core 0, which reads the touch screen */
static uint32_t c_pre, c_post; static int64_t touch_posted = -1; static int64_t tone_end;
static adc_oneshot_unit_handle_t adc;
static void out(int a, int32_t v) {
  const PulseOutput *O = &pulse_outputs[a]; pet_out[a] = v;
  if (O->dev == PIO_PIN) gpio_set_level(O->n, O->active_low ? !v : !!v);
  else if (O->dev == PIO_SPEAKER) { ledc_set_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0, v > 0 ? 128 : 0); ledc_update_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0); tone_end = esp_timer_get_time() + (int64_t)v * 1000; }
}
#define PULSE_REALTIME
#define PULSE_ACT(t, act, v) out((act), (v))
#define PULSE_BEGIN() do { } while (0)
#define PULSE_PRE() do { c_pre = esp_cpu_get_cycle_count(); } while (0)
#define PULSE_POST() do { c_post = esp_cpu_get_cycle_count(); } while (0)
#define PULSE_END(h) do { uint32_t d_ = c_post - c_pre; if (d_ > brain_max_cycles[h]) brain_max_cycles[h] = d_; brain_runs[h]++; \
  uint32_t r_ = (uint32_t)(esp_timer_get_time() - m.t); if (r_ > brain_max_resp_us[h]) brain_max_resp_us[h] = r_; } while (0)
#include "pulse_sched.h"
static int64_t next_due[N_INPUT > 0 ? N_INPUT : 1]; static int last_level[N_INPUT > 0 ? N_INPUT : 1];
void pet_hal_init(void) {
  for (int a = 0; a < N_OUTPUT; a++) { const PulseOutput *O = &pulse_outputs[a];
    if (O->dev == PIO_PIN) { gpio_reset_pin(O->n); gpio_set_direction(O->n, GPIO_MODE_OUTPUT); gpio_set_level(O->n, O->active_low ? 1 : 0); }
    if (O->dev == PIO_SPEAKER) { ledc_timer_config_t t = { .speed_mode = LEDC_LOW_SPEED_MODE, .duty_resolution = LEDC_TIMER_8_BIT, .timer_num = LEDC_TIMER_0, .freq_hz = 2000, .clk_cfg = LEDC_AUTO_CLK }; ledc_timer_config(&t);
      ledc_channel_config_t c = { .gpio_num = O->n, .speed_mode = LEDC_LOW_SPEED_MODE, .channel = LEDC_CHANNEL_0, .timer_sel = LEDC_TIMER_0, .duty = 0 }; ledc_channel_config(&c); } }
  for (int i = 0; i < N_INPUT; i++) { const PulseInput *I = &pulse_inputs[i]; next_due[i] = 0; last_level[i] = -1;
    if (I->dev == PIO_PIN) { gpio_reset_pin(I->n); gpio_set_direction(I->n, GPIO_MODE_INPUT); gpio_set_pull_mode(I->n, I->active_low ? GPIO_PULLUP_ONLY : GPIO_PULLDOWN_ONLY); }
    if (I->dev == PIO_ADC && !adc) { adc_oneshot_unit_init_cfg_t u = { .unit_id = ADC_UNIT_1 }; adc_oneshot_new_unit(&u, &adc); } }
  for (int i = 0; i < N_INPUT; i++) if (pulse_inputs[i].dev == PIO_ADC) { adc_oneshot_chan_cfg_t c = { .atten = ADC_ATTEN_DB_12, .bitwidth = ADC_BITWIDTH_12 }; adc_oneshot_config_channel(adc, ADC_CHANNEL_6, &c); }
}
/* Read every input that is due and give its message to the program; at most one message per input per interval. */
void pet_hal_poll(int64_t now) {
  if (tone_end && now >= tone_end) { ledc_set_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0, 0); ledc_update_duty(LEDC_LOW_SPEED_MODE, LEDC_CHANNEL_0); tone_end = 0; }
  for (int i = 0; i < N_INPUT; i++) { const PulseInput *I = &pulse_inputs[i]; if (now < next_due[i]) continue;
    next_due[i] = now + I->period_us; uint32_t c0 = esp_cpu_get_cycle_count(); i32 a[4] = { 0, 0, 0, 0 }; int give = 1;
    switch (I->dev) {
      case PIO_TIMER: break;
      case PIO_PIN: { int l = gpio_get_level(I->n); if (I->active_low) l = !l; give = l != last_level[i]; last_level[i] = l; a[0] = l; break; }
      case PIO_ADC: { int raw = 0; adc_oneshot_read(adc, ADC_CHANNEL_6, &raw); a[0] = raw; break; }
      case PIO_TOUCH: give = pet_touch_down; a[0] = pet_touch_x; a[1] = pet_touch_y; break;
    }
    if (give) { put(I->handler, a, now); if (I->dev == PIO_TOUCH && touch_posted < 0) touch_posted = now; }
    uint32_t d = esp_cpu_get_cycle_count() - c0; if (d > intake_max_cycles) intake_max_cycles = d; }
}
void brain_advance(int64_t t) { advance(t); }
int brain_handlers(void) { return N_HANDLER; }
const char *brain_name(int h) { return table[h].name; }
long brain_late(void) { return late_n; }
long brain_dropped(void) { return drop_n; }
int pet_outputs(void) { return N_OUTPUT; }
const char *pet_output_name(int a) { return pulse_outputs[a].name; }
