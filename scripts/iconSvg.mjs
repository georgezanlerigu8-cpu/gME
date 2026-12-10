/** The app mark: a mint gear-tooth ring whose base becomes a hill line, on navy → mint. */
export function markSvg({ size = 512, background = true, scale = 1 } = {}) {
  const c = 256;
  const cy = 256 + 22 * scale; // optical centre: the open base makes the mark look top-heavy
  const R = 150 * scale;
  const teeth = 14;
  const toothW = 0.16; // radians
  const out = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2 - Math.PI / 2;
    // Skip teeth along the bottom, where the hill runs through.
    if (a > Math.PI * 0.18 && a < Math.PI * 0.82) continue;
    const p = (ang, r) => `${(c + r * Math.cos(ang)).toFixed(1)},${(cy + r * Math.sin(ang)).toFixed(1)}`;
    out.push(`<polygon points="${p(a - toothW, R - 2)} ${p(a - toothW * 0.7, R + 26 * scale)} ${p(a + toothW * 0.7, R + 26 * scale)} ${p(a + toothW, R - 2)}" fill="#2EE6A8"/>`);
  }
  const arcStart = Math.PI * 0.82, arcEnd = Math.PI * 2.18;
  const pt = (ang) => [c + R * Math.cos(ang), cy + R * Math.sin(ang)];
  const [x1, y1] = pt(arcStart);
  const [x2, y2] = pt(arcEnd);
  const ring = `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} A${R} ${R} 0 1 1 ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#2EE6A8" stroke-width="${22 * scale}" stroke-linecap="round"/>`;
  // Hill: joins the two ends of the ring, rising steeply on the left to a peak like Lincoln's.
  const hill = `<path d="M${x1.toFixed(1)} ${y1.toFixed(1)} C ${c - 70 * scale} ${cy + 50 * scale}, ${c - 10 * scale} ${cy + 30 * scale}, ${c + 30 * scale} ${cy - 45 * scale} C ${c + 45 * scale} ${cy - 70 * scale}, ${c + 70 * scale} ${cy - 10 * scale}, ${x2.toFixed(1)} ${y2.toFixed(1)}" fill="none" stroke="#2EE6A8" stroke-width="${22 * scale}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const bg = background
    ? `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#0B1A3A"/><stop offset="0.6" stop-color="#123C69"/><stop offset="1" stop-color="#00B386"/></linearGradient></defs><rect width="512" height="512" fill="url(#g)"/>`
    : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">${bg}${ring}${out.join('')}${hill}</svg>`;
}
