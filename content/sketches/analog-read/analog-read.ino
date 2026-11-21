// AnalogRead: reads the potentiometer on A0 and prints the value to the serial monitor.
//
// A0 is PC0, input ADC0 of the analog-to-digital converter. analogRead() starts one
// conversion and returns a number from 0 (0 V) to 1023 (just under 5 V).

const int SENSOR_PIN = A0;

void setup() {
  Serial.begin(9600);
}

void loop() {
  int value = analogRead(SENSOR_PIN);
  float volts = value * (5.0 / 1024.0);
  Serial.print("A0 = ");
  Serial.print(value);
  Serial.print("  (");
  Serial.print(volts, 2);
  Serial.println(" V)");
  delay(250);
}
