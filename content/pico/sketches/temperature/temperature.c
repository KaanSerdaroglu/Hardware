// Temperature: the RP2040 measures its own temperature with its ADC and prints it every second.
//
// The temperature sensor is the ADC's fifth input (input 4). Its voltage falls as the chip
// warms; the datasheet's formula turns the reading into degrees Celsius.

#include <stdio.h>
#include "pico/stdlib.h"
#include "hardware/adc.h"

int main() {
    stdio_init_all();
    adc_init();
    adc_set_temp_sensor_enabled(true);
    adc_select_input(4);
    while (true) {
        uint16_t raw = adc_read();
        float volts = raw * 3.3f / 4096;
        float celsius = 27 - (volts - 0.706f) / 0.001721f;
        printf("Temperature: %.1f C\n", celsius);
        sleep_ms(1000);
    }
}
