// Blink: the LED on the Pico turns on for half a second, then off for half a second.
//
// The LED is wired to GPIO 25. gpio_init() hands the pin to SIO, the processors' own fast I/O;
// gpio_set_dir() makes it an output; gpio_put() sets it high (LED on) or low (LED off).

#include "pico/stdlib.h"

const uint LED_PIN = 25;

int main() {
    gpio_init(LED_PIN);
    gpio_set_dir(LED_PIN, GPIO_OUT);
    while (true) {
        gpio_put(LED_PIN, 1);
        sleep_ms(500);
        gpio_put(LED_PIN, 0);
        sleep_ms(500);
    }
}
