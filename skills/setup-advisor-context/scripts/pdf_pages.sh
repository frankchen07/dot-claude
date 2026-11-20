#!/bin/sh
# Per-page PDF text via macOS PDFKit (no installs). Use when the Read tool can't open a PDF.
#   pdf_pages.sh FILE.pdf > out.txt         text with "===== PAGE N =====" markers;
#                                            stderr reports page count and image-only (no-text) pages
#   pdf_pages.sh FILE.pdf N out.png [SCALE]  render page N to PNG (default scale 2) so it can be
#                                            read visually with the Read tool
# Pages with no text layer are scans or images: render them, don't skip them.
f=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
[ -f "$f" ] || { echo "no such file: $1" >&2; exit 1; }
if [ -n "$2" ]; then
  out=$(cd "$(dirname "$3")" && pwd)/$(basename "$3")
  osascript -l JavaScript - "$f" "$2" "$out" "${4:-2}" <<'JS'
ObjC.import("PDFKit"); ObjC.import("AppKit");
function run(a) {
  var d = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(a[0]));
  var p = d.pageAtIndex(parseInt(a[1]) - 1), s = parseFloat(a[3]);
  if (p.isNil()) throw "page out of range";
  var b = p.boundsForBox($.kPDFDisplayBoxMediaBox);
  var w = Math.round(b.size.width * s), h = Math.round(b.size.height * s);
  var rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, w, h, 8, 4, true, false, $.NSDeviceRGBColorSpace, 0, 0);
  $.NSGraphicsContext.saveGraphicsState;
  var ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
  $.NSGraphicsContext.setCurrentContext(ctx);
  $.NSColor.whiteColor.setFill; $.NSRectFill($.NSMakeRect(0, 0, w, h));
  var cg = ctx.CGContext; $.CGContextScaleCTM(cg, s, s);
  p.drawWithBoxToContext($.kPDFDisplayBoxMediaBox, cg);
  $.NSGraphicsContext.restoreGraphicsState;
  var png = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $());
  if (!png.writeToFileAtomically(a[2], true)) throw "could not write " + a[2];
  return "wrote " + a[2] + " (" + w + "x" + h + ")";
}
JS
  exit $?
fi
osascript -l JavaScript - "$f" <<'JS'
ObjC.import("PDFKit"); ObjC.import("Foundation");
function run(a) {
  var d = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(a[0]));
  if (d.isNil()) throw "PDFKit could not open " + a[0];
  var out = [], empty = [];
  for (var i = 0; i < d.pageCount; i++) {
    var s = d.pageAtIndex(i).string, t = (s.isNil() ? "" : s.js);
    if (!t.trim()) empty.push(i + 1);
    out.push("===== PAGE " + (i + 1) + " =====\n" + (t.trim() ? t : "[no text layer]"));
  }
  var err = $.NSFileHandle.fileHandleWithStandardError;
  var msg = "pages=" + d.pageCount + " image-only=" + (empty.join(",") || "none") + "\n";
  err.writeData($(msg).dataUsingEncoding($.NSUTF8StringEncoding));
  return out.join("\n");
}
JS
