/* Pulse survival cat on the ESP32-2432S028 ("Cheap Yellow Display").
   Core 1: the garden and the Pulse brain, one step every millisecond of real time; the brain runs from IRAM.
   Core 0: draws the garden on the 320x240 ST7789 screen in bands, reads the touch screen, prints timing over USB.
   Tap the sky to drop a hawk from that side (above the cat: a flower pot), the ground to send a dog or a snake. */
#include <stdio.h>
#include <string.h>
#include <math.h>
#include <inttypes.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/spi_master.h"
#include "driver/gpio.h"
#include "esp_timer.h"
#include "esp_cpu.h"
#include "esp_rom_sys.h"
#include "esp_heap_caps.h"
#include "world.h"
#include "brain.h"

#define PIN_MOSI 13
#define PIN_MISO 12
#define PIN_SCLK 14
#define PIN_CS 15
#define PIN_DC 2
#define PIN_BL 21
#define T_CLK 25
#define T_MOSI 32
#define T_MISO 39
#define T_CS 33
#define T_IRQ 36
#define W 320
#define H 240
#define BAND 40

/* ---------- core 1: garden + brain in real time ---------- */
static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static WorldView shared;
static volatile int req_kind = -1, req_side, req_revive;
static volatile uint32_t tick_late_max_us, ticks_late, step_max_cycles;
static void core1(void *arg) {
  world_init(20261229);
  int64_t next = esp_timer_get_time() + 1000;
  for (uint32_t k = 0;; k++) {
    while (esp_timer_get_time() < next) { }
    int64_t late = esp_timer_get_time() - next; next += 1000;
    if (late > tick_late_max_us) tick_late_max_us = (uint32_t)late;
    if (late > 1000) { ticks_late++; if (late > 50000) next = esp_timer_get_time() + 1000; }
    if (req_kind >= 0) { world_throw(req_kind, req_side); req_kind = -1; }
    if (req_revive) { world_revive(); req_revive = 0; }
    uint32_t c0 = esp_cpu_get_cycle_count(); world_step(); uint32_t d = esp_cpu_get_cycle_count() - c0;
    if (d > step_max_cycles) step_max_cycles = d;
    if (k % 10 == 0) { WorldView v; world_view(&v); portENTER_CRITICAL(&mux); shared = v; portEXIT_CRITICAL(&mux); }
  }
}

/* ---------- display ---------- */
static spi_device_handle_t lcd;
static void dc(int v) { gpio_set_level(PIN_DC, v); }
static void cmd(uint8_t c) { spi_transaction_t t = { .length = 8, .tx_buffer = &c }; dc(0); spi_device_polling_transmit(lcd, &t); }
static void data(const void *d, int n) { spi_transaction_t t = { .length = n * 8, .tx_buffer = d }; dc(1); spi_device_polling_transmit(lcd, &t); }
static void cmd1(uint8_t c, uint8_t v) { cmd(c); data(&v, 1); }
static void window(int x0, int y0, int x1, int y1) { uint8_t a[4] = { x0 >> 8, x0, x1 >> 8, x1 }, b[4] = { y0 >> 8, y0, y1 >> 8, y1 }; cmd(0x2A); data(a, 4); cmd(0x2B); data(b, 4); cmd(0x2C); }
static void lcd_init(void) {
  cmd(0x01); vTaskDelay(pdMS_TO_TICKS(150)); cmd(0x11); vTaskDelay(pdMS_TO_TICKS(120));
  cmd1(0x3A, 0x55);   /* 16 bits per pixel */
  cmd1(0x36, 0xA0);   /* landscape, turned 180 degrees for this board, RGB */
  cmd(0x20);          /* inversion off: confirmed on this board */
  cmd(0x29);
}

#include "draw.inc"

/* ---------- touch (XPT2046, bit-banged; mapping confirmed on this board) ---------- */
static uint16_t ttx(uint8_t c) {
  for (int i = 7; i >= 0; i--) { gpio_set_level(T_MOSI, (c >> i) & 1); esp_rom_delay_us(2); gpio_set_level(T_CLK, 1); esp_rom_delay_us(2); gpio_set_level(T_CLK, 0); }
  gpio_set_level(T_MOSI, 0); uint16_t r = 0;
  for (int i = 0; i < 16; i++) { gpio_set_level(T_CLK, 1); esp_rom_delay_us(2); r = (r << 1) | gpio_get_level(T_MISO); gpio_set_level(T_CLK, 0); esp_rom_delay_us(2); }
  return (r >> 3) & 0xFFF;
}
static int touch(int *sx, int *sy) {
  if (gpio_get_level(T_IRQ)) return 0;
  gpio_set_level(T_CS, 0); int z1 = ttx(0xB1), z2 = ttx(0xC1); ttx(0xD1); int x = ttx(0xD1); ttx(0x91); int y = ttx(0x91); ttx(0x90); gpio_set_level(T_CS, 1);
  if (z1 + 4095 - z2 < 300) return 0;
  *sx = (x - 200) * W / 3700; *sy = (y - 240) * H / 3600; return 1;
}

void app_main(void) {
  gpio_config_t o = { .pin_bit_mask = (1ULL << PIN_DC) | (1ULL << PIN_BL) | (1ULL << T_CLK) | (1ULL << T_MOSI) | (1ULL << T_CS), .mode = GPIO_MODE_OUTPUT }; gpio_config(&o);
  gpio_config_t in = { .pin_bit_mask = (1ULL << T_MISO) | (1ULL << T_IRQ), .mode = GPIO_MODE_INPUT }; gpio_config(&in);
  gpio_set_level(T_CS, 1); gpio_set_level(T_CLK, 0); gpio_set_level(PIN_BL, 1);
  spi_bus_config_t bus = { .mosi_io_num = PIN_MOSI, .miso_io_num = PIN_MISO, .sclk_io_num = PIN_SCLK, .quadwp_io_num = -1, .quadhd_io_num = -1, .max_transfer_sz = W * BAND * 2 + 8 };
  spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO);
  spi_device_interface_config_t dev = { .clock_speed_hz = 40000000, .mode = 0, .spics_io_num = PIN_CS, .queue_size = 2 };
  spi_bus_add_device(SPI2_HOST, &dev, &lcd);
  for (int i = 0; i < 2; i++) buf[i] = heap_caps_malloc(W * BAND * 2, MALLOC_CAP_DMA);
  lcd_init();
  for (int y = 0; y < H; y++) { float u = fminf(1, y / GY); int r = u < .55f ? 226 + (int)((247 - 226) * u / .55f) : 247 + (int)((252 - 247) * (u - .55f) / .45f), g = u < .55f ? 104 + (int)((169 - 104) * u / .55f) : 169 + (int)((220 - 169) * (u - .55f) / .45f), b = u < .55f ? 95 + (int)((139 - 95) * u / .55f) : 139 + (int)((166 - 139) * (u - .55f) / .45f); sky[y] = RGB(r, g, b); }
  vTaskDelay(pdMS_TO_TICKS(1000));
  printf("\n=== PULSE CAT ON THE CHEAP YELLOW DISPLAY ===\nCore 1: garden + Pulse brain every 1 ms. Core 0: screen and touch. Tap to throw a threat.\n");
  xTaskCreatePinnedToCore(core1, "pulse", 6144, NULL, configMAX_PRIORITIES - 1, NULL, 1);
  int64_t next_beat = esp_timer_get_time() + 10000000, next_report = esp_timer_get_time() + 30000000, t_fps = esp_timer_get_time(); int frames = 0, fps = 0, was_touching = 0; uint32_t frame_max_us = 0;
  spi_transaction_t tr[2]; int pending = 0;
  for (;;) {
    int64_t f0 = esp_timer_get_time();
    portENTER_CRITICAL(&mux); v = shared; portEXIT_CRITICAL(&mux);
    cam = v.cat.x - W / S / 2;
    for (int x = 0; x < W; x++) { float u1 = (x / S + cam * .12f) / 1.7f, u2 = (x / S + cam * .3f) / .9f;
      hill1[x] = (short)(GY - S * (1.6f + .3f * (sinf(u1) + .5f * sinf(u1 * 2.3f + 1)))); hill2[x] = (short)(GY - S * (1.25f + .22f * (sinf(u2) + .5f * sinf(u2 * 2.3f + 1)))); }
    uint32_t bm = 0; int bh = 0; for (int h = 0; h < brain_handlers(); h++) if (brain_max_cycles[h] > bm) { bm = brain_max_cycles[h]; bh = h; }
    snprintf(hud1, sizeof hud1, "LIVES %d  FOOD %d  DODGED %d/%d  MICE %d", v.lives, (int)v.energy, v.dodged, v.met, v.mice);
    static int last_ms = -1; static int64_t ms_changed; if (v.ms != last_ms) { last_ms = v.ms; ms_changed = f0; }
    if (f0 - ms_changed > 1000000) snprintf(hud2, sizeof hud2, "GARDEN STOPPED AT %d.%dS", v.ms / 1000, v.ms / 100 % 10);
    else snprintf(hud2, sizeof hud2, "REACT %dMS  BRAIN %.1fUS  %dFPS  %dS", v.last_react, bm / 240.0, fps, v.ms / 1000);
    for (int b = 0; b < H / BAND; b++) {
      px = buf[b & 1]; by0 = b * BAND; draw_band();
      if (pending) { spi_transaction_t *r; spi_device_get_trans_result(lcd, &r, portMAX_DELAY); pending = 0; }
      window(0, by0, W - 1, by0 + BAND - 1); dc(1);
      tr[b & 1] = (spi_transaction_t){ .length = W * BAND * 16, .tx_buffer = px };
      spi_device_queue_trans(lcd, &tr[b & 1], portMAX_DELAY); pending = 1;
    }
    if (pending) { spi_transaction_t *r; spi_device_get_trans_result(lcd, &r, portMAX_DELAY); pending = 0; }
    int tx, ty; if (touch(&tx, &ty)) { if (!was_touching) {
        if (v.dead) req_revive = 1;
        else { float cx = X(v.cat.x); if (ty < GY - 1.4f * S) { req_side = fabsf(tx - cx) < 40 ? 0 : (tx < cx ? -1 : 1); req_kind = req_side == 0 ? POT : HAWK; if (req_side == 0) req_side = 1; }
               else { req_side = tx < cx ? -1 : 1; req_kind = fabsf(tx - cx) < 90 ? SNAKE : DOG; } }
        printf("Tap at %d,%d: %s\n", tx, ty, v.dead ? "start again" : req_kind == POT ? "flower pot" : req_kind == HAWK ? "hawk" : req_kind == SNAKE ? "snake" : "dog"); }
      was_touching = 1; } else was_touching = 0;
    uint32_t fu = (uint32_t)(esp_timer_get_time() - f0); if (fu > frame_max_us) frame_max_us = fu;
    frames++; if (esp_timer_get_time() - t_fps > 1000000) { fps = frames; frames = 0; t_fps = esp_timer_get_time(); }
    if (esp_timer_get_time() > next_beat) { next_beat = esp_timer_get_time() + 10000000;
      printf("beat %llds: garden %d ms, cat x %d cm mode %d, threats %d, lives %d, fps %d, free stack %u\n", esp_timer_get_time() / 1000000, v.ms, (int)(v.cat.x * 100), v.cat.mode, v.n, v.lives, fps, (unsigned)uxTaskGetStackHighWaterMark(NULL)); }
    if (esp_timer_get_time() > next_report) {
      next_report = esp_timer_get_time() + 30000000;
      printf("\n=== PULSE CAT (ESP32, brain on core 1, screen on core 0) | %.1f min ===\n", esp_timer_get_time() / 60e6);
      printf("   garden: lives %d, dodged %d of %d, mice %d, last reaction %d ms\n", v.lives, v.dodged, v.met, v.mice, v.last_react);
      for (int h = 0; h < brain_handlers(); h++) printf("   %-14s max %5" PRIu32 " cycles = %6.2f us   runs %" PRIu32 "\n", brain_name(h), brain_max_cycles[h], brain_max_cycles[h] / 240.0, brain_runs[h]);
      printf("   brain late %ld, dropped %ld | slowest 1 ms step %.1f us | tick late max %" PRIu32 " us, ticks over 1 ms late %" PRIu32 "\n", brain_late(), brain_dropped(), step_max_cycles / 240.0, tick_late_max_us, ticks_late);
      printf("   screen %d fps, slowest frame %" PRIu32 " us\n=== end ===\n", fps, frame_max_us);
      (void)bh;
    }
  }
}
