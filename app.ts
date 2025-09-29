interface Point { x: number; y: number; }

const canvas = document.getElementById('c') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;

function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

const EPS = 1e-9;

function dist2(a: Point, b: Point) { const dx = a.x - b.x, dy = a.y - b.y; return dx*dx + dy*dy; }

function pointOnSegment(p: Point, a: Point, b: Point): boolean {
  const minx = Math.min(a.x, b.x) - 1e-6, maxx = Math.max(a.x, b.x) + 1e-6;
  const miny = Math.min(a.y, b.y) - 1e-6, maxy = Math.max(a.y, b.y) + 1e-6;
  if (p.x + 1e-6 < minx || p.x - 1e-6 > maxx || p.y + 1e-6 < miny || p.y - 1e-6 > maxy) return false;
  const dx1 = b.x - a.x, dy1 = b.y - a.y;
  const dx2 = p.x - a.x, dy2 = p.y - a.y;
  const cross = Math.abs(dx1*dy2 - dy1*dx2);
  return cross <= 1e-6;
}

function pointInPolygon(poly: Point[], p: Point): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[j], b = poly[i];
    if (pointOnSegment(p, a, b)) return true;
    const intersects = ((a.y > p.y) !== (b.y > p.y)) &&
      (p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y + (Math.abs(b.y - a.y) < 1e-12 ? 1e-12 : 0)) + a.x);
    if (intersects) inside = !inside;
  }
  return inside;
}

function distanceToSegment(p: Point, a: Point, b: Point) {
  const vx = b.x - a.x, vy = b.y - a.y;
  const wx = p.x - a.x, wy = p.y - a.y;
  const denom = vx*vx + vy*vy;
  if (denom <= EPS) return { point: { x: a.x, y: a.y }, t: 0, dist2: dist2(p, a) };
  let t = (wx*vx + wy*vy) / denom;
  if (t < 0) t = 0; else if (t > 1) t = 1;
  const proj = { x: a.x + t*vx, y: a.y + t*vy };
  return { point: proj, t, dist2: dist2(p, proj) };
}

function closestPointInPolygon(poly: Point[], pos: Point): Point {
  if (!poly || poly.length === 0) return { x: pos.x, y: pos.y };
  if (poly.length >= 3 && pointInPolygon(poly, pos)) return { x: pos.x, y: pos.y };
  let best: { point: Point; dist2: number } | null = null;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i+1) % poly.length];
    const d = distanceToSegment(pos, a, b);
    if (!best || d.dist2 < best.dist2 - EPS) best = { point: d.point, dist2: d.dist2 };
  }
  if (!best) {
    let bestV: Point | null = null; let md = Infinity;
    for (const v of poly) {
      const d2 = dist2(v, pos);
      if (d2 < md) { md = d2; bestV = v; }
    }
    return bestV ? { x: bestV.x, y: bestV.y } : { x: pos.x, y: pos.y };
  }
  return best.point;
}

function createSamples(w: number, h: number) {
  const marginX = w * 0.08;
  const marginY = h * 0.08;
  const boxW = (w - marginX*3) / 2;
  const boxH = (h - marginY*3) / 2;

  const boxes = [
    { x: marginX, y: marginY, w: boxW, h: boxH }, // top-left
    { x: marginX*2 + boxW, y: marginY, w: boxW, h: boxH }, // top-right
    { x: marginX, y: marginY*2 + boxH, w: boxW, h: boxH }, // bottom-left
    { x: marginX*2 + boxW, y: marginY*2 + boxH, w: boxW, h: boxH }, // bottom-right
  ];

  const polys: Point[][] = [];

  {
    const B = boxes[0];
    const cx = B.x + B.w*0.5, cy = B.y + B.h*0.48;
    const s = Math.min(B.w, B.h) * 0.5;
    polys.push([ {x:cx, y:cy - s}, {x:cx - s, y:cy + s*0.6}, {x:cx + s, y:cy + s*0.6} ]);
  }

  // top-right: square
  {
    const B = boxes[1];
    const pad = Math.min(B.w, B.h)*0.1;
    polys.push([ {x:B.x+pad, y:B.y+pad}, {x:B.x+B.w-pad, y:B.y+pad}, {x:B.x+B.w-pad, y:B.y+B.h-pad}, {x:B.x+pad, y:B.y+B.h-pad} ]);
  }

  // bottom-left: concave 'caret' shape / inverted V
  {
    const B = boxes[2];
    const pad = Math.min(B.w, B.h)*0.08;
    const left = { x: B.x + pad, y: B.y + pad };
    const right = { x: B.x + B.w - pad, y: B.y + pad };
    const midTop = { x: B.x + B.w*0.5, y: B.y + B.h*0.45 };
    const bottomLeft = { x: B.x + pad, y: B.y + B.h - pad };
    const bottomRight = { x: B.x + B.w - pad, y: B.y + B.h - pad };
    polys.push([ left, midTop, right, bottomRight, bottomLeft ]);
  }

  // bottom-right: pentagon
  {
    const B = boxes[3];
    const cx = B.x + B.w*0.5, cy = B.y + B.h*0.55;
    const r = Math.min(B.w, B.h) * 0.35;
    const pts: Point[] = [];
    for (let i=0;i<5;i++) {
      const a = (Math.PI*2) * (i/5) - Math.PI/2;
      pts.push({ x: cx + Math.cos(a)*r, y: cy + Math.sin(a)*r });
    }
    polys.push(pts);
  }

  return polys;
}

let polys = createSamples(canvas.clientWidth, canvas.clientHeight);

window.addEventListener('resize', () => {
  resize();
  polys = createSamples(canvas.clientWidth, canvas.clientHeight);
});

const pos: Point = { x: canvas.clientWidth*0.2, y: canvas.clientHeight*0.2 };
canvas.addEventListener('mousemove', (e) => {
  const rect = canvas.getBoundingClientRect();
  pos.x = e.clientX - rect.left;
  pos.y = e.clientY - rect.top;
});

function draw() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  ctx.clearRect(0,0,w,h);

  for (const poly of polys) {
    ctx.beginPath();
    ctx.moveTo(poly[0].x, poly[0].y);
    for (let i=1;i<poly.length;i++) ctx.lineTo(poly[i].x, poly[i].y);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    ctx.fill();

    ctx.lineWidth = 2;
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.stroke();

    for (const v of poly) {
      ctx.beginPath();
      ctx.arc(v.x, v.y, 2, 0, Math.PI*2);
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.fill();
    }

    const closest = closestPointInPolygon(poly, pos);
 
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(closest.x, closest.y);
    ctx.setLineDash([6,6]);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(closest.x, closest.y, 5, 0, Math.PI*2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(closest.x, closest.y, 10, 0, Math.PI*2);
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 12, 0, Math.PI*2);
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(pos.x, pos.y, 3, 0, Math.PI*2);
  ctx.fillStyle = 'rgba(255,255,255,0.95)';
  ctx.fill();

  requestAnimationFrame(draw);
}

requestAnimationFrame(draw);

(window as any)._polys = polys;
(window as any)._closest = closestPointInPolygon;
