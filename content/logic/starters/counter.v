// A 4-bit counter: counts up by one on each rising clock edge, back to 0 on reset.
module counter (
    input            clk,
    input            reset,
    output reg [3:0] count
);
  always @(posedge clk) begin
    if (reset) count <= 4'd0;
    else count <= count + 4'd1;
  end
endmodule
