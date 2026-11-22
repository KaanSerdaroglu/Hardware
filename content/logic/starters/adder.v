// A 4-bit adder: y = a + b, with the carry out of the top bit.
module adder (
    input  [3:0] a,
    input  [3:0] b,
    output [3:0] y,
    output       carry
);
  assign {carry, y} = a + b;
endmodule
