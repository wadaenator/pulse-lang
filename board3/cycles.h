#pragma once
#include "pico/stdlib.h"
#ifdef __riscv
#include "hardware/riscv.h"
static inline void cycles_on(void) { riscv_clear_csr(RVCSR_MCOUNTINHIBIT_OFFSET, 1u); }
static inline __attribute__((always_inline)) uint32_t cycles(void) { return riscv_read_csr(RVCSR_MCYCLE_OFFSET); }
#define CHIP "RISC-V"
#else
#include "hardware/structs/m33.h"
static inline void cycles_on(void) { m33_hw->demcr |= M33_DEMCR_TRCENA_BITS; m33_hw->dwt_cyccnt = 0; m33_hw->dwt_ctrl |= M33_DWT_CTRL_CYCCNTENA_BITS; }
static inline __attribute__((always_inline)) uint32_t cycles(void) { __asm volatile("isb"); return m33_hw->dwt_cyccnt; }
#define CHIP "Arm"
#endif
typedef struct { const char *name; uint32_t lo, hi; int32_t shi, bound; } Res;
