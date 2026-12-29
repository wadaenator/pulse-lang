#pragma once
#include <stdint.h>
#include "esp_cpu.h"
#include "freertos/FreeRTOS.h"
/* CCOUNT: the core's own cycle counter. Interrupts masked up to the level FreeRTOS uses (Wi-Fi is off). */
static inline __attribute__((always_inline)) uint32_t cycles(void) { return esp_cpu_get_cycle_count(); }
#define IRQ_OFF() uint32_t irq_state_ = portSET_INTERRUPT_MASK_FROM_ISR()
#define IRQ_ON() portCLEAR_INTERRUPT_MASK_FROM_ISR(irq_state_)
#define CHIP "ESP32 (Xtensa LX6)"
typedef struct { const char *name; uint32_t lo, hi; int32_t shi, bound; } Res;
