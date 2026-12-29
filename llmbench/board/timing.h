#pragma once
#include "pico/stdlib.h"
#include "hardware/sync.h"
#ifdef __riscv
#include "hardware/riscv.h"
static inline __attribute__((always_inline)) uint32_t cycles(void) { return riscv_read_csr(RVCSR_MCYCLE_OFFSET); }
#else
#include "hardware/structs/m33.h"
static inline __attribute__((always_inline)) uint32_t cycles(void) { __asm volatile("isb"); return m33_hw->dwt_cyccnt; }
#endif
typedef struct { uint32_t worst, events, acts, sum; uint64_t total; } Result;
