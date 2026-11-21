// Button: the L LED lights while the button on pin 2 is pressed.
//
// Pin 2 is PD2. INPUT_PULLUP turns on the pin's internal pull-up resistor, so the pin reads
// HIGH while the button is open and LOW while it is pressed (it connects the pin to ground).

const int BUTTON_PIN = 2;
const int LED_PIN = 13;

void setup() {
  pinMode(BUTTON_PIN, INPUT_PULLUP);
  pinMode(LED_PIN, OUTPUT);
}

void loop() {
  bool pressed = digitalRead(BUTTON_PIN) == LOW;
  digitalWrite(LED_PIN, pressed ? HIGH : LOW);
}
