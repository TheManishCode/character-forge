import { readFileSync } from 'node:fs';
import { parseObj, parseProxyFit, fitProxy } from '../src/core/cc0Head';

const base = parseObj(readFileSync('public/base/makehuman-base.obj', 'utf8'));
const shirt = parseObj(readFileSync('public/base/clothes/male_crude_tshirt/crude_male_shirt.obj', 'utf8'));
const fitText = readFileSync('public/base/clothes/male_crude_tshirt/crude_male_shirt.mhclo', 'utf8');
const fit = parseProxyFit(fitText);

const ranges: string[] = [];
for (const line of fitText.split('\n')) {
  const h = line.trim().split(/\s+/);
  if (h[0] === 'x_scale' || h[0] === 'y_scale' || h[0] === 'z_scale') ranges.push(line.trim());
}
let nX = 0, nY = 0, nZ = 0;
for (let i = 0; i < fit.scaleX.length; i++) { if (fit.scaleRanges.some(r=>r.axis===0)) nX++; if (fit.scaleRanges.some(r=>r.axis===1)) nY++; if (fit.scaleRanges.some(r=>r.axis===2)) nZ++; }
console.log('scale lines:', ranges);
console.log('fit verts:', fit.scaleX.length, 'non-1 x/y/z:', nX, nY, nZ);

const fitted = fitProxy(shirt, fit, base)!;
// pick a vertex in the scaled range and one outside it
const inside = Math.min(fit.scaleX.length - 1, 600);
const outside = fit.scaleX.length - 1;
for (const v of [inside, outside]) {
  const pv = shirt.sourceVertex ? shirt.sourceVertex[v] : v;
  const ox = fit.offset[pv * 3], oy = fit.offset[pv * 3 + 1], oz = fit.offset[pv * 3 + 2];
  let bx = 0, by = 0, bz = 0;
  for (let k = 0; k < 3; k++) {
    const bi = fit.index[pv * 3 + k], w = fit.weight[pv * 3 + k];
    bx += base.positions[bi * 3] * w; by += base.positions[bi * 3 + 1] * w; bz += base.positions[bi * 3 + 2] * w;
  }
  console.log(JSON.stringify({
    v, pv,
    offset: [+ox.toFixed(5), +oy.toFixed(5), +oz.toFixed(5)],
    scale: [fit.scaleX[pv], fit.scaleY[pv], fit.scaleZ[pv]],
    scaledOffset: [+(ox * fit.scaleX[pv]).toFixed(5), +(oy * fit.scaleY[pv]).toFixed(5), +(oz * fit.scaleZ[pv]).toFixed(5)],
    onBody: [+bx.toFixed(5), +by.toFixed(5), +bz.toFixed(5)],
    fitted: [+fitted[v * 3].toFixed(5), +fitted[v * 3 + 1].toFixed(5), +fitted[v * 3 + 2].toFixed(5)],
  }));
}
