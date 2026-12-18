import React from "react";

// Side elevations in the article view. The baseline is y=252.
export const iron = "#28343d",
  steel = "#89979e",
  silver = "#dce3e4",
  gold = "#efaa29",
  red = "#cb4727",
  olive = "#657449";
export const box = (x, y, w, h, fill = iron, rx = 3) => <rect {...{ x, y, fill, rx }} width={w} height={h} />;
export const disc = (cx, cy, r, fill = iron) => <circle {...{ cx, cy, r, fill }} />;
export const panel = (d, fill = gold) => <path {...{ d, fill }} />;
export const tube = (d, strokeWidth = 6, stroke = iron) => (
  <path {...{ d, strokeWidth, stroke }} strokeLinejoin="round" strokeLinecap="round" fill="none" />
);
export const wheel = (x, r, y = 252 - r) => (
  <>
    {disc(x, y, r)}
    {disc(x, y, r * 0.64, steel)}
    {disc(x, y, r * 0.42, silver)}
    {disc(x, y, r * 0.19)}
  </>
);
export const vents = (x, y, w, n = 5) => (
  <g>
    {Array.from({ length: n }, (_, i) => (
      <rect key={i} x={x} y={y + i * 6} width={w} height="3" rx="1" fill={iron} />
    ))}
  </g>
);
