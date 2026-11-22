// Timer/Counter0, counting: an 8-bit counter with an overflow flag.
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
      count <= count + 8'd1;
      // 1 for the one tick after count wraps from 255 to 0.
      ovf   <= (count == 8'd255);
    end
  end
endmodule
