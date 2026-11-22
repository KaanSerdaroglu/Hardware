// Hello: the Pico prints a line over UART0 every second, and echoes back what you type.
//
// stdio_init_all() sends printf to UART0 on GPIO 0 (TX) and GPIO 1 (RX) at 115200 baud. The
// serial monitor under the board is wired to those pins.

#include <stdio.h>
#include "pico/stdlib.h"

int main() {
    stdio_init_all();
    int count = 0;
    while (true) {
        printf("Hello from the Pico! (%d)\n", count++);
        // Wait up to a second for something typed, and send it straight back.
        int c = getchar_timeout_us(1000000);
        if (c != PICO_ERROR_TIMEOUT) printf("You typed: %c\n", c);
    }
}
