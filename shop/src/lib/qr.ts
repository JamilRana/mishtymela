import qrcode from "qrcode-generator";

// Without this, anything outside plain ASCII (for example a Bengali code) is stored wrongly and cannot be read back.
qrcode.stringToBytes =
  qrcode.stringToBytesFuncs?.["UTF-8"] ??
  ((s: string) => Array.from(new TextEncoder().encode(s)));

/** A QR code as an SVG string (square, no fixed size: the caller sizes the wrapper). */
export function generateQrSvg(text: string): string {
  const qr = qrcode(0, "M"); // 0 = smallest version that fits the text; "M" survives a scratched label
  qr.addData(text);
  qr.make();
  return qr.createSvgTag({ cellSize: 1, margin: 0, scalable: true });
}
