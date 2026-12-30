/* A Pulse pet on the ESP32-2432S028 ("Cheap Yellow Display"), driven by real devices.
   Core 1: the Pulse program (pet.pulse) and its devices: it reads the light sensor, the BOOT button and the
   touch position at the intervals the source declares, and drives the RGB LED and the speaker.
   Core 0: draws the pet from the program's screen outputs, reads the touch screen, and prints a report every 10 s.
   Try: stroke the screen three times; press BOOT to feed it; cover the light sensor (next to the LED) to make it sleep. */
#include <stdio.h>
#include <string.h>
#include <math.h>
#include <inttypes.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/spi_master.h"
#include "driver/gpio.h"
#include "esp_timer.h"
#include "esp_rom_sys.h"
#include "esp_heap_caps.h"
#include "pet.h"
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
enum { RED, GREEN, BLUE, FACE, FOOD, BEEP, LIGHT };   /* the order of the outputs in pet.pulse */
static volatile uint32_t loop_max_us;
static void core1(void *arg) {
  pet_hal_init(); int64_t last = esp_timer_get_time();
  for (;;) { int64_t now = esp_timer_get_time(); uint32_t gap = (uint32_t)(now - last); if (gap > loop_max_us) loop_max_us = gap; last = now;
    pet_hal_poll(now); brain_advance(now); }
}
/* ---------- display ---------- */
static spi_device_handle_t lcd;
static void dc(int v) { gpio_set_level(PIN_DC, v); }
static void cmd(uint8_t c) { spi_transaction_t t = { .length = 8, .tx_buffer = &c }; dc(0); spi_device_polling_transmit(lcd, &t); }
static void data(const void *d, int n) { spi_transaction_t t = { .length = n * 8, .tx_buffer = d }; dc(1); spi_device_polling_transmit(lcd, &t); }
static void cmd1(uint8_t c, uint8_t v) { cmd(c); data(&v, 1); }
static void window(int x0, int y0, int x1, int y1) { uint8_t a[4] = { x0 >> 8, x0, x1 >> 8, x1 }, b[4] = { y0 >> 8, y0, y1 >> 8, y1 }; cmd(0x2A); data(a, 4); cmd(0x2B); data(b, 4); cmd(0x2C); }
static void lcd_init(void) { cmd(0x01); vTaskDelay(pdMS_TO_TICKS(150)); cmd(0x11); vTaskDelay(pdMS_TO_TICKS(120)); cmd1(0x3A, 0x55); cmd1(0x36, 0xA0); cmd(0x20); cmd(0x29); }
#include "draw_prims.inc"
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
/* ---------- the pet ---------- */
static const char *FACES[] = { "ASLEEP", "CONTENT", "HAPPY", "HUNGRY", "STARTLED", "EATING" };
static const uint16_t BG[] = { RGB(30, 34, 70), RGB(250, 236, 200), RGB(255, 214, 150), RGB(240, 190, 180), RGB(255, 245, 160), RGB(214, 240, 190) };
static int face, food, led[3]; static char hud1[48], hud2[48], hud3[48];
static void draw_band(void) {
  uint16_t fur = RGB(232, 150, 70), dark = RGB(60, 40, 30), cx = 160;
  rect(0, by0, W, BAND, BG[face]);
  tri(cx - 70, 70, cx - 40, 20, cx - 18, 62, fur); tri(cx + 70, 70, cx + 40, 20, cx + 18, 62, fur);   /* ears */
  ellipse(cx, 112, 78, 64, fur); ellipse(cx, 136, 40, 26, RGB(250, 220, 190));                         /* head, muzzle */
  if (face == 0) { rect(cx - 44, 100, 26, 4, dark); rect(cx + 18, 100, 26, 4, dark); text(cx + 60, 40, "Z", RGB(220, 220, 255)); text(cx + 74, 26, "Z", RGB(220, 220, 255)); }
  else if (face == 4) { ellipse(cx - 30, 100, 16, 18, RGB(255, 255, 255)); ellipse(cx + 30, 100, 16, 18, RGB(255, 255, 255)); ellipse(cx - 30, 100, 5, 6, dark); ellipse(cx + 30, 100, 5, 6, dark); }
  else if (face == 2) { tri(cx - 44, 104, cx - 30, 92, cx - 16, 104, dark); tri(cx + 16, 104, cx + 30, 92, cx + 44, 104, dark); }
  else { ellipse(cx - 30, 100, 9, face == 3 ? 6 : 11, dark); ellipse(cx + 30, 100, 9, face == 3 ? 6 : 11, dark); }
  tri(cx - 7, 126, cx + 7, 126, cx, 134, RGB(200, 80, 90));                                              /* nose */
  if (face == 2 || face == 5) ellipse(cx, 148, 12, 8, RGB(200, 80, 90)); else if (face == 3) rect(cx - 12, 150, 24, 3, dark); else rect(cx - 8, 146, 16, 3, dark);
  rect(20, 190, 280, 12, RGB(90, 90, 90)); rect(20, 190, 280 * food / 100, 12, food < 25 ? RGB(220, 60, 50) : RGB(80, 180, 80));
  uint16_t ink = face == 0 ? RGB(230, 230, 255) : RGB(40, 30, 30);
  text(8, 8, hud1, ink); text(8, 208, hud2, ink); text(8, 224, hud3, ink);
  for (int i = 0; i < 3; i++) if (led[i]) ellipse(296 + 0, 16 + i * 0, 8, 8, i == 0 ? RGB(255, 40, 40) : i == 1 ? RGB(40, 220, 40) : RGB(60, 90, 255));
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
  lcd_init(); vTaskDelay(pdMS_TO_TICKS(500));
  printf("\n=== PULSE PET ON THE CHEAP YELLOW DISPLAY ===\nStroke the screen three times, press BOOT to feed, cover the light sensor to make it sleep.\n");
  xTaskCreatePinnedToCore(core1, "pulse", 6144, NULL, configMAX_PRIORITIES - 1, NULL, 1);
  spi_transaction_t tr[2]; int pending = 0; int64_t next_report = esp_timer_get_time() + 10000000; int touches = 0, was = 0; uint32_t frame_max = 0;
  for (;;) {
    int64_t f0 = esp_timer_get_time();
    int tx, ty, t = touch(&tx, &ty); if (t) { pet_touch_x = tx; pet_touch_y = ty; } pet_touch_down = t; if (t && !was) touches++; was = t;
    face = pet_out[FACE]; if (face < 0 || face > 5) face = 1; food = pet_out[FOOD]; if (food < 0) food = 0; if (food > 100) food = 100;
    for (int i = 0; i < 3; i++) led[i] = pet_out[i];
    snprintf(hud1, sizeof hud1, "%s  FOOD %d  LIGHT %d", FACES[face], food, (int)pet_out[LIGHT]);
    snprintf(hud2, sizeof hud2, "TOUCH ANSWERED IN %dUS MAX", (int)brain_max_resp_us[0]);
    uint32_t bm = 0; for (int h = 0; h < brain_handlers(); h++) if (brain_max_cycles[h] > bm) bm = brain_max_cycles[h];
    snprintf(hud3, sizeof hud3, "BRAIN %.1fUS  LATE %ld", bm / 240.0, brain_late());
    for (int b = 0; b < H / BAND; b++) {
      px = buf[b & 1]; by0 = b * BAND; draw_band();
      if (pending) { spi_transaction_t *r; spi_device_get_trans_result(lcd, &r, portMAX_DELAY); pending = 0; }
      window(0, by0, W - 1, by0 + BAND - 1); dc(1);
      tr[b & 1] = (spi_transaction_t){ .length = W * BAND * 16, .tx_buffer = px };
      spi_device_queue_trans(lcd, &tr[b & 1], portMAX_DELAY); pending = 1;
    }
    if (pending) { spi_transaction_t *r; spi_device_get_trans_result(lcd, &r, portMAX_DELAY); pending = 0; }
    uint32_t fu = (uint32_t)(esp_timer_get_time() - f0); if (fu > frame_max) frame_max = fu;
    if (esp_timer_get_time() > next_report) { next_report = esp_timer_get_time() + 10000000;
      printf("\n=== PULSE PET | %.1f min | face %s, food %d, touches %d ===\n", esp_timer_get_time() / 60e6, FACES[face], food, touches);
      for (int h = 0; h < brain_handlers(); h++) printf("   %-14s handler max %5" PRIu32 " cycles = %6.2f us | arrival to done max %6" PRIu32 " us | runs %" PRIu32 "\n", brain_name(h), brain_max_cycles[h], brain_max_cycles[h] / 240.0, brain_max_resp_us[h], brain_runs[h]);
      printf("   reading the devices: max %.1f us | late %ld, dropped %ld | slowest core-1 loop %" PRIu32 " us | slowest frame %" PRIu32 " us\n=== end ===\n", intake_max_cycles / 240.0, brain_late(), brain_dropped(), loop_max_us, frame_max);
    }
  }
}
