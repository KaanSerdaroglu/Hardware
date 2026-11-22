// Fade: the LED on GPIO 25 brightens and dims smoothly.
//
// The LED's pin is handed to the PWM block instead of SIO. Its slice counts from 0 to a wrap
// value again and again, and the pin is high while the count is below the level set here, so a
// higher level keeps the LED on for longer in each cycle and it looks brighter.

#include "pico/stdlib.h"
#include "hardware/pwm.h"

const uint LED_PIN = 25;

int main() {
    gpio_set_function(LED_PIN, GPIO_FUNC_PWM);
    uint slice = pwm_gpio_to_slice_num(LED_PIN);
    pwm_set_wrap(slice, 255);
    pwm_set_enabled(slice, true);

    int level = 0;
    int step = 5;
    while (true) {
        pwm_set_gpio_level(LED_PIN, level);
        level += step;
        if (level <= 0 || level >= 255) step = -step;
        sleep_ms(30);
    }
}
