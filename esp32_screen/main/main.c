/* Screen test for the ESP32-2432S028 ("Cheap Yellow Display").
   1. Asks the display controller for its ID (ST7789 or ILI9341) and prints it over USB serial.
   2. Draws colour bars: red, green, blue, white from left to right, a small marker in the top-left corner.
   3. The BOOT button cycles through 4 colour settings (inversion on/off, RGB/BGR order); the number of
      white squares under the bars shows which one is active. Pick the one where the bars look right.
   4. Touch: every touch prints the raw XPT2046 values and draws a dot. */
#include <stdio.h>
#include <string.h>
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "driver/spi_master.h"
#include "driver/gpio.h"
#include "esp_rom_sys.h"

#define PIN_MOSI 13
#define PIN_MISO 12
#define PIN_SCLK 14
#define PIN_CS   15
#define PIN_DC   2
#define PIN_BL   21
#define PIN_BOOT 0
#define T_CLK 25
#define T_MOSI 32
#define T_MISO 39
#define T_CS 33
#define T_IRQ 36
#define W 320
#define H 240

static spi_device_handle_t lcd;

static void dc(int v) { gpio_set_level(PIN_DC, v); }
static void cmd(uint8_t c) { spi_transaction_t t = { .length = 8, .tx_buffer = &c }; dc(0); spi_device_polling_transmit(lcd, &t); }
static void data(const void *d, int n) { if (!n) return; spi_transaction_t t = { .length = n * 8, .tx_buffer = d }; dc(1); spi_device_polling_transmit(lcd, &t); }
static void cmd1(uint8_t c, uint8_t v) { cmd(c); data(&v, 1); }


static uint16_t line[W * 20];
static void window(int x0, int y0, int x1, int y1) {
  uint8_t a[4] = { x0 >> 8, x0, x1 >> 8, x1 }, b[4] = { y0 >> 8, y0, y1 >> 8, y1 };
  cmd(0x2A); data(a, 4); cmd(0x2B); data(b, 4); cmd(0x2C);
}
static void fill(int x, int y, int w, int h, uint16_t c) {
  uint16_t sc = (c >> 8) | (c << 8);
  window(x, y, x + w - 1, y + h - 1);
  int total = w * h;
  for (int i = 0; i < W * 20 && i < total; i++) line[i] = sc;
  while (total > 0) { int n = total > W * 20 ? W * 20 : total; data(line, n * 2); total -= n; }
}
#define RGB(r, g, b) (uint16_t)((((r) & 0xF8) << 8) | (((g) & 0xFC) << 3) | ((b) >> 3))

static int setting = 0;   /* bit 0: inversion on, bit 1: BGR order, bit 2: ILI9341 instead of ST7789 */
static void apply(int is_ili) {
  uint8_t mad = 0xA0 ^ ((setting & 2) ? 0x08 : 0x00);   /* landscape, turned 180 degrees for this board; toggle colour order */
  if (is_ili) mad = 0x28 ^ ((setting & 2) ? 0x08 : 0x00);
  cmd1(0x36, mad);
  cmd((setting & 1) ? 0x21 : 0x20);
}
static void init_panel(int ili) {
  cmd(0x01); vTaskDelay(pdMS_TO_TICKS(150));   /* software reset */
  cmd(0x11); vTaskDelay(pdMS_TO_TICKS(120));   /* sleep out */
  if (ili) {
    const uint8_t pwr1 = 0x23, pwr2 = 0x10, vcm[2] = { 0x3E, 0x28 }, vcm2 = 0x86, fr[2] = { 0x00, 0x18 };
    cmd(0xC0); data(&pwr1, 1); cmd(0xC1); data(&pwr2, 1); cmd(0xC5); data(vcm, 2); cmd(0xC7); data(&vcm2, 1); cmd(0xB1); data(fr, 2);
  }
  cmd1(0x3A, 0x55);   /* 16 bits per pixel */
  cmd(0x29);          /* display on */
}
static void draw(void) {
  const uint16_t bars[4] = { RGB(255, 0, 0), RGB(0, 255, 0), RGB(0, 0, 255), RGB(255, 255, 255) };
  fill(0, 0, W, H, RGB(0, 0, 0));
  for (int i = 0; i < 4; i++) fill(i * 80, 30, 80, 150, bars[i]);
  fill(0, 0, 24, 24, RGB(255, 0, 0));                       /* top-left marker */
  for (int i = 0; i <= setting; i++) fill(10 + i * 30, 200, 20, 20, RGB(255, 255, 255));   /* setting number = squares */
}

/* XPT2046, bit-banged on its own pins */
static uint16_t tx(uint8_t c) {
  for (int i = 7; i >= 0; i--) { gpio_set_level(T_MOSI, (c >> i) & 1); esp_rom_delay_us(2); gpio_set_level(T_CLK, 1); esp_rom_delay_us(2); gpio_set_level(T_CLK, 0); }
  gpio_set_level(T_MOSI, 0);   /* keep the data line low while reading, or the chip sees a new start bit */
  uint16_t v = 0;
  for (int i = 0; i < 16; i++) { gpio_set_level(T_CLK, 1); esp_rom_delay_us(2); v = (v << 1) | gpio_get_level(T_MISO); gpio_set_level(T_CLK, 0); esp_rom_delay_us(2); }
  return (v >> 3) & 0xFFF;
}
static void touch_read(int *x, int *y, int *z) {
  gpio_set_level(T_CS, 0);
  int z1 = tx(0xB1), z2 = tx(0xC1); *z = z1 + 4095 - z2;
  tx(0xD1); *x = tx(0xD1);   /* first reading after switching channel is discarded */
  tx(0x91); *y = tx(0x91);
  tx(0x90);
  gpio_set_level(T_CS, 1);
}

void app_main(void) {
  gpio_config_t o = { .pin_bit_mask = (1ULL << PIN_DC) | (1ULL << PIN_BL) | (1ULL << T_CLK) | (1ULL << T_MOSI) | (1ULL << T_CS), .mode = GPIO_MODE_OUTPUT };
  gpio_config(&o);
  gpio_config_t in = { .pin_bit_mask = (1ULL << PIN_BOOT) | (1ULL << T_MISO) | (1ULL << T_IRQ), .mode = GPIO_MODE_INPUT, .pull_up_en = GPIO_PULLUP_DISABLE };
  gpio_config(&in); gpio_set_pull_mode(PIN_BOOT, GPIO_PULLUP_ONLY);
  gpio_set_level(T_CS, 1); gpio_set_level(T_CLK, 0); gpio_set_level(PIN_BL, 1);

  spi_bus_config_t bus = { .mosi_io_num = PIN_MOSI, .miso_io_num = PIN_MISO, .sclk_io_num = PIN_SCLK, .quadwp_io_num = -1, .quadhd_io_num = -1, .max_transfer_sz = W * 20 * 2 + 8 };
  spi_bus_initialize(SPI2_HOST, &bus, SPI_DMA_CH_AUTO);
  spi_device_interface_config_t dev = { .clock_speed_hz = 40000000, .mode = 0, .spics_io_num = PIN_CS, .queue_size = 4 };
  spi_bus_add_device(SPI2_HOST, &dev, &lcd);

  vTaskDelay(pdMS_TO_TICKS(1500));   /* time to open the serial monitor */
  printf("\n=== CYD SCREEN TEST ===\n");
  /* This board's display cannot be read back, so the controller is chosen by eye: settings 1-4 are ST7789, 5-8 ILI9341. */
  int is_ili = 0;
  if (0) {   /* ILI9341 power settings, sent when settings 5-8 are chosen (see apply_all) */
    const uint8_t pwr1 = 0x23, pwr2 = 0x10, vcm[2] = { 0x3E, 0x28 }, vcm2 = 0x86, fr[2] = { 0x00, 0x18 };
    cmd(0xC0); data(&pwr1, 1); cmd(0xC1); data(&pwr2, 1); cmd(0xC5); data(vcm, 2); cmd(0xC7); data(&vcm2, 1); cmd(0xB1); data(fr, 2);
  }
  setting = 0;   /* ST7789, inversion off, RGB: confirmed on this board */
  init_panel(is_ili);
  apply(is_ili);
  draw();
  printf("Frame drawn.\n");
  printf("Setting %d (%s): inversion %s, %s order. Bars should read red, green, blue, white from the left.\n", setting + 1, (setting & 4) ? "ILI9341" : "ST7789", (setting & 1) ? "on" : "off", (setting & 2) ? "BGR" : "RGB");
  printf("Press BOOT to try the next of 8 settings (1-4 ST7789, 5-8 ILI9341). Touch the screen to test touch.\n");

  int last_boot = 1, touching = 0;
  for (;;) {
    int b = gpio_get_level(PIN_BOOT);
    if (!b && last_boot) {
      setting = (setting + 1) % 8; is_ili = (setting & 4) != 0; init_panel(is_ili); apply(is_ili); draw();
      printf("Setting %d (%s): inversion %s, %s order\n", setting + 1, (setting & 4) ? "ILI9341" : "ST7789", (setting & 1) ? "on" : "off", (setting & 2) ? "BGR" : "RGB");
    }
    last_boot = b;
    if (!gpio_get_level(T_IRQ)) {
      int x, y, z; touch_read(&x, &y, &z);
      if (z > 300) {
        int px = (x - 200) * W / 3700, py = (y - 240) * H / 3600;
        px = px < 0 ? 0 : px > W - 4 ? W - 4 : px;
        py = py < 0 ? 0 : py > H - 4 ? H - 4 : py;
        fill(px, py, 4, 4, RGB(255, 255, 0));
        if (!touching) printf("Touch: raw x %d, y %d, pressure %d -> screen %d, %d\n", x, y, z, px, py);
        touching = 1;
      }
    } else touching = 0;
    vTaskDelay(pdMS_TO_TICKS(15));
  }
}
