const WIDTH = 210;
const HEIGHT = 168;
const HAND = '#b9aebd';
const ACTIVE = '#8956cb';
const FINGERS = [
  { number: 1, x: -66, y: 96, baseX: -31, baseY: 127, width: 23 },
  { number: 2, x: -37, y: 52, baseX: -25, baseY: 108, width: 22 },
  { number: 3, x: -8, y: 38, baseX: -6, baseY: 105, width: 23 },
  { number: 4, x: 21, y: 49, baseX: 15, baseY: 106, width: 21 },
  { number: 5, x: 48, y: 70, baseX: 32, baseY: 114, width: 18 },
];

function drawHand(ctx, direction, notes) {
  ctx.translate(WIDTH / 2, 0);
  const palm = new Path2D();
  palm.moveTo(-24, 161);
  palm.bezierCurveTo(-24, 145, -43, 128, -42, 111);
  palm.bezierCurveTo(-42, 94, -16, 89, 7, 91);
  palm.bezierCurveTo(31, 92, 45, 105, 43, 124);
  palm.quadraticCurveTo(40, 142, 26, 161);
  palm.closePath();

  ctx.lineCap = 'round';
  for (const { number, x, y, baseX, baseY, width } of FINGERS) {
    ctx.strokeStyle = notes.has(number) ? ACTIVE : HAND;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(baseX * direction, baseY);
    ctx.quadraticCurveTo(x * direction, (baseY + y) / 2, x * direction, y);
    ctx.stroke();
  }
  ctx.save();
  ctx.scale(direction, 1);
  ctx.fillStyle = HAND;
  ctx.fill(palm);
  ctx.restore();

  ctx.fillStyle = '#53278b';
  ctx.font = '700 15px system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const { number, x, y, width } of FINGERS) {
    if (notes.has(number)) ctx.fillText(notes.get(number), x * direction, y - width / 2 - 6);
  }
}

export function createHandDiagram({ hand, handVi, chordKeys }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'hand-diagram';
  canvas.width = WIDTH * 2;
  canvas.height = HEIGHT * 2;
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', `Sơ đồ bàn ${handVi}. ${chordKeys.map((key) => `Ngón ${key.finger} trên phím ${key.label}`).join(', ')}.`);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.scale(2, 2);
    drawHand(ctx, hand === 'right' ? 1 : -1, new Map(chordKeys.map(({ finger, label }) => [finger, label])));
  }
  return canvas;
}
