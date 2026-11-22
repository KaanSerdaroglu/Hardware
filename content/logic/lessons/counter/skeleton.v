// Timer/Counter0, counting: an 8-bit counter with an overflow flag.
// Keep the port names: the lab lines them up with the chip's TCNT0 and TOV0.
module timer_count (
    input            clk,
    input            reset,
    output reg [7:0] count,
    output reg       ovf
);
  always @(posedge clk) begin
    if (reset) begin
      count <= 8'd0;
      ovf   <= 1'b0;
    end else begin
      // TODO: add one to count on every clock tick.
      count <= count;
      // TODO: make ovf 1 for the one tick after count wraps from 255 to 0.
      ovf   <= 1'b0;
    end
  end
endmodule
