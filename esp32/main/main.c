/* Pulse ESP32 suite: the measurements from the Pico 2 W board suites, on the ESP32 (Xtensa LX6, 240 MHz, Wi-Fi off).
   Core 0: cat brain and benchmarks in timing mode and the fast build (IRAM, interrupts off), the brain from flash,
           the brain with interrupts on, and the dispatch cost. Core 1: the brain alone with interrupts on.
   Prints the slowest case so far every 30 seconds over the USB serial port (115200 baud). */
#include <stdio.h>
#include <inttypes.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "esp_timer.h"
#include "cycles_esp.h"
typedef int (*SuiteFn)(Res **, uint32_t, uint32_t, int);
int suite_cat_timing(Res **, uint32_t, uint32_t, int), suite_calib_timing(Res **, uint32_t, uint32_t, int);
int suite_cat_fast(Res **, uint32_t, uint32_t, int), suite_calib_fast(Res **, uint32_t, uint32_t, int);
int suite_cat_flash(Res **, uint32_t, uint32_t, int), suite_cat_irq0(Res **, uint32_t, uint32_t, int), suite_cat_core1(Res **, uint32_t, uint32_t, int);
void dispatch_round(uint32_t over);
typedef struct { uint32_t put, put_drop, select, around, flush, total; } Worst;
extern Worst DW[6]; extern const int DK[6];
static void nothing(const int32_t *a) { (void)a; }
static uint32_t overhead(void) { uint32_t o = ~0u; for (int i = 0; i < 1000; i++) { void (*volatile f)(const int32_t *) = nothing; IRQ_OFF(); uint32_t c0 = cycles(); f(0); uint32_t d = cycles() - c0; IRQ_ON(); if (d < o) o = d; } return o; }
static volatile uint32_t rounds1;
static void core1(void *p) { (void)p; uint32_t o = overhead(); Res *r; for (uint32_t k = 1;; k++) { suite_cat_core1(&r, o, 99991u * k, 200); rounds1 = k; } }
static void table_print(const char *title, SuiteFn f) {
  Res *r; int n = f(&r, 0, 0, 0); double w = 0, l = 1e9;
  printf("-- %s\n", title);
  for (int h = 0; h < n; h++) { if (r[h].bound <= 5) continue; double c = (double)r[h].hi / r[h].bound; if (c > w) w = c; if (c < l) l = c;
    printf("   %-14s max %5" PRIu32 " cycles  bound %4" PRId32 " steps  %.2f cycles/step  (min %" PRIu32 ")\n", r[h].name, r[h].hi, r[h].bound, c, r[h].lo); }
  printf("   worst %.2f, least %.2f cycles per step\n", w, l);
}
static void line(const char *title, SuiteFn f) {
  Res *r; int n = f(&r, 0, 0, 0); double w = 0; uint32_t loom = 0, patch = 0;
  for (int h = 0; h < n; h++) { if (r[h].bound <= 5) continue; double c = (double)r[h].hi / r[h].bound; if (c > w) w = c; if (r[h].name[0] == 'F') loom = r[h].hi; if (r[h].name[0] == 'E') patch = r[h].hi; }
  printf("   %-34s worst %.2f cycles/step  loom %5" PRIu32 "  patch %6" PRIu32 " cycles\n", title, w, loom, patch);
}
void app_main(void) {
  vTaskDelay(pdMS_TO_TICKS(500));
  uint32_t over = overhead();
  xTaskCreatePinnedToCore(core1, "pulse1", 4096, NULL, 5, NULL, 1);
  uint64_t runs = 0; int64_t next = esp_timer_get_time() + 5000000;
  for (uint32_t k = 1;; k++) {
    Res *r; uint32_t seed = 2463534242u + k * 7919u;
    suite_cat_timing(&r, over, seed, 200); suite_calib_timing(&r, over, seed + 1, 200);
    suite_cat_fast(&r, over, seed, 200); suite_calib_fast(&r, over, seed + 1, 200);
    suite_cat_flash(&r, over, seed, 200); suite_cat_irq0(&r, over, seed, 200);
    dispatch_round(over);
    runs += 200;
    if (k % 20 == 0) vTaskDelay(1);   /* let the idle task and the serial driver run */
    if (esp_timer_get_time() > next) {
      next = esp_timer_get_time() + 30000000;
      printf("\n=== PULSE ESP32 SUITE (%s, %d MHz) | %llu runs per handler | %.1f min ===\n", CHIP, CONFIG_ESP_DEFAULT_CPU_FREQ_MHZ, (unsigned long long)runs, esp_timer_get_time() / 60e6);
      table_print("cat brain, timing mode (IRAM, interrupts off)", suite_cat_timing); table_print("benchmarks, timing mode", suite_calib_timing);
      table_print("cat brain, fast tuned", suite_cat_fast); table_print("benchmarks, fast tuned", suite_calib_fast);
      printf("-- placement and interrupts (timing mode)\n");
      line("IRAM, interrupts off", suite_cat_timing); line("flash (cached), interrupts off", suite_cat_flash);
      line("IRAM, core 0, interrupts on", suite_cat_irq0); line("IRAM, core 1 alone, interrupts on", suite_cat_core1);
      printf("   (core 1 rounds: %" PRIu32 ")\n", rounds1);
      printf("-- dispatch cost (cycles; total = put with drop + around + flush)\n   queued   put  put+drop  select  around  flush   total\n");
      uint32_t worst = 0;
      for (int i = 0; i < 6; i++) { printf("   %6d  %4" PRIu32 "  %8" PRIu32 "  %6" PRIu32 "  %6" PRIu32 "  %5" PRIu32 "  %6" PRIu32 "\n", DK[i], DW[i].put, DW[i].put_drop, DW[i].select, DW[i].around, DW[i].flush, DW[i].total); if (DW[i].total > worst) worst = DW[i].total; }
      printf("   worst dispatch: %" PRIu32 " cycles = %.2f us\n", worst, worst / (double)CONFIG_ESP_DEFAULT_CPU_FREQ_MHZ);
      printf("=== end (overhead %" PRIu32 " cycles subtracted) ===\n", over);
      fflush(stdout);
    }
  }
}
