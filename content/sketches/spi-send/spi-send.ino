// SPI send: every 50 ms, the SPI block sends "Hi". With SS (pin 10) low, it shifts each byte
// out on MOSI (pin 11), most significant bit first, one bit per clock on SCK (pin 13).
#include <SPI.h>

const int SS_PIN = 10;

void setup() {
  pinMode(SS_PIN, OUTPUT);
  digitalWrite(SS_PIN, HIGH);
  SPI.begin();
}

void loop() {
  digitalWrite(SS_PIN, LOW);
  SPI.transfer('H');
  SPI.transfer('i');
  digitalWrite(SS_PIN, HIGH);
  delay(50);
}
