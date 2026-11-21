// Blink: the L LED next to pin 13 turns on for one second, then off for one second.
//
// Pin 13 is the chip's pin PB5. pinMode() makes it an output; digitalWrite() drives it
// high (5 V, LED on) or low (0 V, LED off). Open PORTB in the chip explorer to see the bit.

const int LED_PIN = 13;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  digitalWrite(LED_PIN, HIGH);
  delay(1000);
  digitalWrite(LED_PIN, LOW);
  delay(1000);
}
