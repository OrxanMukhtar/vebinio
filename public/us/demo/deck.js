// Where each card sits in the deck. `d` is the signed distance from the middle card, in cards.
export const wrap = (d, n) => { const m = ((d % n) + n) % n; return m > n / 2 ? m - n : m; };

const stops = (a, pts) => { for (let i = 1; i < pts.length; i++) if (a <= pts[i][0]) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i]; return y0 + (y1 - y0) * (a - x0) / (x1 - x0); } return pts.at(-1)[1]; };

/** x is in card widths; scale, shade and alpha are 0 to 1. */
export const pose = d => {
  const a = Math.abs(d);
  return { x: a && Math.sign(d) * stops(a, [[0, 0], [1, .86], [2, 1.5], [2.5, 1.58]]), scale: stops(a, [[0, 1], [1, .74], [2, .58], [2.5, .5]]), shade: stops(a, [[0, 0], [1, .28], [2, .46], [2.5, .6]]), alpha: stops(a, [[0, 1], [2, 1], [2.5, 0]]) };
};

/** The card to rest on after a release at `pos`, moving at `v` cards per second. */
export const settle = (pos, v) => { const here = Math.round(pos); return Math.max(here - 1, Math.min(here + 1, Math.round(pos + v * .18))); };

/** Index of the free card closest to `from`, or `from` when none is free. */
export const nearest = (from, free) => free.map((ok, i) => [ok, Math.abs(wrap(i - from, free.length)), i]).filter(x => x[0]).sort((a, b) => a[1] - b[1] || a[2] - b[2])[0]?.[2] ?? from;
