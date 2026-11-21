// Serial: says hello, then sends back every line you type in the serial monitor.
//
// Serial uses the chip's USART0 on pins 0 (RXD) and 1 (TXD). On a real Uno those pins also
// go to the USB chip, which is how the text reaches your computer.

String line = "";

void setup() {
  Serial.begin(9600);
  Serial.println("Hello from the ATmega328P!");
  Serial.println("Type something and press Enter.");
}

void loop() {
  while (Serial.available() > 0) {
    char c = Serial.read();
    if (c == '\n' || c == '\r') {
      if (line.length() > 0) {
        Serial.print("You sent: ");
        Serial.println(line);
        line = "";
      }
    } else {
      line += c;
    }
  }
}
