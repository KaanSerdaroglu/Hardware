// Timer/Counter0, fast PWM: the counter, and an output that is high until count reaches duty.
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

  // Set at the bottom (count 0), cleared when count matches duty.
  assign pwm = count < duty;
endmodule
