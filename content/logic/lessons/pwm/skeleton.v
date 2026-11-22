// Timer/Counter0, fast PWM: the counter, and an output that is high until count reaches duty.
// Keep the port names: the lab feeds duty from the chip's OCR0A and compares pwm with pin 6.
module timer_pwm (
    input            clk,
    input            reset,
    input      [7:0] duty,
    output reg [7:0] count,
    output           pwm
);
  always @(posedge clk) begin
    if (reset) count <= 8'd0;
    else count <= count + 8'd1;
  end

  // TODO: make pwm 1 from the bottom of the count until count reaches duty, then 0.
  assign pwm = 1'b0;
endmodule
