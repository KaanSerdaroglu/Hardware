// The SPI block sending one byte: a shift register that puts out one bit per SCK clock,
// most significant bit first (SPI mode 0).
module spi_send (
    input        clk,
    input        reset,
    input  [7:0] data,
    output reg   sck,
    output       mosi,
    output reg   done
);
  reg [7:0] shift;
  reg [2:0] sent;

  always @(posedge clk) begin
    if (reset) begin
      shift <= data;
      sck   <= 1'b0;
      sent  <= 3'd0;
      done  <= 1'b0;
    end else if (!done) begin
      sck <= ~sck;
      // On each falling edge of SCK, move the next bit to the top.
      if (sck) begin
        shift <= {shift[6:0], 1'b0};
        sent  <= sent + 3'd1;
        if (sent == 3'd7) done <= 1'b1;
      end
    end
  end

  assign mosi = shift[7];
endmodule
