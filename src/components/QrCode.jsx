import React, { useMemo } from "react";
import qrcode from "qrcode-generator";

const QUIET = 4; // modules of white border scanners need around the code

/** The QR matrix for a text: { size, dark(row, col) }. Error correction M (15%). */
export function qrMatrix(text) {
  const qr = qrcode(0, "M"); // 0: smallest version that fits
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  return { size: n, dark: (r, c) => qr.isDark(r, c) };
}

/** One SVG path for the dark modules (a run of dark modules in a row is one rectangle). */
export function qrPath({ size, dark }) {
  let d = "";
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!dark(r, c)) continue;
      let w = 1;
      while (c + w < size && dark(r, c + w)) w++;
      d += `M${c + QUIET} ${r + QUIET}h${w}v1h-${w}z`;
      c += w - 1;
    }
  }
  return d;
}

/** A scannable QR code for `value`, drawn as SVG so it stays sharp at any size and in print. */
const QrCode = ({ value, size = 240, label }) => {
  const { box, path } = useMemo(() => {
    const m = qrMatrix(value);
    return { box: m.size + QUIET * 2, path: qrPath(m) };
  }, [value]);
  return (
    <svg className="qr-code" viewBox={`0 0 ${box} ${box}`} width={size} height={size} role="img" aria-label={label || `QR code for ${value}`} shapeRendering="crispEdges">
      <rect width={box} height={box} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
};

/** A PNG (data URL) of the QR code, for "Download QR code". */
export function qrPng(value, px = 1024, caption = "") {
  const m = qrMatrix(value);
  const box = m.size + QUIET * 2;
  const scale = Math.floor(px / box);
  const side = box * scale;
  const captionH = caption ? Math.round(side * 0.09) : 0;
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side + captionH;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#000";
  for (let r = 0; r < m.size; r++) for (let c = 0; c < m.size; c++) if (m.dark(r, c)) ctx.fillRect((c + QUIET) * scale, (r + QUIET) * scale, scale, scale);
  if (caption) {
    ctx.font = `600 ${Math.round(captionH * 0.45)}px -apple-system, "Segoe UI", Roboto, Arial, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, side / 2, side + captionH / 2 - QUIET * scale * 0.4);
  }
  return canvas.toDataURL("image/png");
}

export default QrCode;
