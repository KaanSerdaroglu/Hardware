// PIO blink: a state machine in the PIO block blinks the LED on GPIO 25 by itself.
//
// The PIO block runs tiny programs of its own (pio-blink.pio). The processor loads the program,
// gives the pin to the state machine, slows the state machine's clock down, sends it one number
// (how long each half of the blink lasts) and is then free: here it just sleeps.

#include "pico/stdlib.h"
#include "hardware/pio.h"
#include "hardware/clocks.h"
#include "pio-blink.pio.h"

const uint LED_PIN = 25;

int main() {
    PIO pio = pio0;
    uint offset = pio_add_program(pio, &blink_program);
    uint sm = pio_claim_unused_sm(pio, true);

    pio_sm_config config = blink_program_get_default_config(offset);
    sm_config_set_set_pins(&config, LED_PIN, 1);
    // Run the state machine at 1/2000 of the system clock: 62.5 kHz instead of 125 MHz.
    sm_config_set_clkdiv(&config, 2000);
    pio_gpio_init(pio, LED_PIN);
    pio_sm_set_consecutive_pindirs(pio, sm, LED_PIN, 1, true);
    pio_sm_init(pio, sm, offset, &config);
    pio_sm_set_enabled(pio, sm, true);

    // Each loop takes one cycle of the state machine's clock, so half a second is half its rate.
    pio_sm_put_blocking(pio, sm, clock_get_hz(clk_sys) / 2000 / 2);
    while (true) sleep_ms(1000);
}
