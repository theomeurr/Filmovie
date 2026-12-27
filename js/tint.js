// Tire d'une affiche sa teinte la plus marquante, assombrie juste assez pour porter du texte blanc.
const SIZE = 32;
const BINS = 18;

export async function tintOf(src) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, SIZE, SIZE);
  const px = ctx.getImageData(0, 0, SIZE, SIZE).data;

  // Chaque pixel vote pour sa famille de teinte, selon son intensité.
  const bins = Array.from({ length: BINS }, () => [0, 0, 0, 0]);
  for (let i = 0; i < px.length; i += 4) {
    const [r, g, b] = [px[i], px[i + 1], px[i + 2]];
    const max = Math.max(r, g, b), delta = max - Math.min(r, g, b);
    const hue = !delta ? 0 : max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    const vote = delta * (max / 255) + 1;
    const bin = bins[Math.floor((hue / 6) * BINS) % BINS];
    bin[0] += r * vote; bin[1] += g * vote; bin[2] += b * vote; bin[3] += vote;
  }
  const best = bins.reduce((a, b) => (b[3] > a[3] ? b : a));
  let rgb = best.slice(0, 3).map((v) => v / best[3]);
  if (Math.max(...rgb) - Math.min(...rgb) < 18) return '#474d5e'; // affiche en noir et blanc
  const mean = (rgb[0] + rgb[1] + rgb[2]) / 3;
  rgb = rgb.map((v) => Math.min(255, Math.max(0, mean + (v - mean) * 1.35)));
  while (contrastWithWhite(rgb) < 6.5) rgb = rgb.map((v) => v * 0.95);
  return '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}

function contrastWithWhite(rgb) {
  const [r, g, b] = rgb.map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}
