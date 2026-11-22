// The SPI block sending one byte: a shift register that puts out one bit per SCK clock,
// most significant bit first (SPI mode 0).
// Keep the port names: the lab loads data with the byte the chip sent and compares sck, mosi
// and done with the SPI transfer. One clock tick here is half an SCK period.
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
      // TODO: toggle sck on every tick.
      // TODO: on each falling edge of sck (when sck is 1 before the toggle), shift the next
      //       bit to the top, count it in sent, and set done after the eighth.
    end
  end

  assign mosi = shift[7];
endmodule
