import { stock } from "../player/stock";

// The same print wraps the 3D hinge vertically and sits horizontally on the shelf.
export function archivePrint(c: CanvasRenderingContext2D) {
  c.save();
  c.fillStyle = stock.paper;
  c.fillRect(0, 0, 1440, 100);
  c.translate(0, 50);
  c.textBaseline = "middle";
  c.fillStyle = stock.signal;
  c.font = '750 68px "Roboto Condensed", sans-serif';
  c.fillText("01", 1332, 3);
  c.fillStyle = stock.ink;
  c.font = '800 63px "Geist Variable", sans-serif';
  c.fillText("VaultMM", 35, 2);
  c.font = 'italic 62px "Newsreader Variable", Georgia, serif';
  c.fillText("Analog Archive", 369, 6);
  c.font = "38px monospace";
  c.fillText("VMM-CD-001", 1050, 1);
  c.fillRect(1300, -32, 3, 64);
  c.restore();
}
