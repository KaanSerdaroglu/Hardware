// A 2-to-1 multiplexer: sel picks which input reaches y.
module mux (
    input  a,
    input  b,
    input  sel,
    output y
);
  assign y = sel ? b : a;
endmodule
