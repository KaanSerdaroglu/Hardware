// Fade: an LED on pin 6 slowly brightens and dims.
//
// Pin 6 is PD6, the OC0A output of Timer/Counter0. analogWrite() does not make a real
// in-between voltage: it switches the pin on and off very fast (PWM), and the share of time
// it spends on sets how bright the LED looks. The value 0..255 ends up in OCR0A.

const int LED_PIN = 6;

int brightness = 0;
int step = 5;

void setup() {
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  analogWrite(LED_PIN, brightness);
  brightness = brightness + step;
  if (brightness <= 0 || brightness >= 255) {
    step = -step;  // turn around at both ends
  }
  delay(30);
}
