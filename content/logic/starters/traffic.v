// A traffic light: a state machine that steps red → green → yellow → red on each clock tick.
module traffic (
    input      clk,
    input      reset,
    output     red,
    output     yellow,
    output     green
);
  localparam RED = 2'd0, GREEN = 2'd1, YELLOW = 2'd2;
  reg [1:0] state;

  always @(posedge clk) begin
    if (reset) state <= RED;
    else
      case (state)
        RED:     state <= GREEN;
        GREEN:   state <= YELLOW;
        default: state <= RED;
      endcase
  end

  assign red    = state == RED;
  assign green  = state == GREEN;
  assign yellow = state == YELLOW;
endmodule
