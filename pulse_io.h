/* Devices for Pulse programs: what an "input" or "output" declaration in the source becomes in C.
   The compiler emits pulse_inputs[] and pulse_outputs[]; a board file (pulse_hal_*.h) reads and drives the devices. */
#ifndef PULSE_IO_H
#define PULSE_IO_H
enum { PIO_NONE, PIO_TIMER, PIO_PIN, PIO_ADC, PIO_TOUCH, PIO_SCREEN, PIO_SPEAKER, PIO_LOG, PIO_EXTERN };
typedef struct { int handler, dev, n; int32_t period_us; int active_low; const char *name; } PulseInput;
typedef struct { int dev, n, active_low; const char *name; } PulseOutput;
#endif
