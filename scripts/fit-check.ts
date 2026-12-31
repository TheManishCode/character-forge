/** Where does a garment actually sit on the body, in metres, against landmarks? */
import { readFileSync } from 'node:fs';
import { fitProxy, parseObj, parseProxyFit, transformLike } from '../src/core/cc0Head';
import { computeLandmarks } from '../src/core/anatomy';
import { DEFAULT_PARAMS } from '../src/core/params';

const [objPath, mhcloPath] = process.argv.slice(2);
const base = parseObj(readFileSync('public/base/makehuman-base.obj', 'utf8'));
const L = computeLandmarks({ ...DEFAULT_PARAMS, height: 1.75 });
const garment = parseObj(readFileSync(objPath, 'utf8'));
const fit = parseProxyFit(readFileSync(mhcloPath, 'utf8'));
const fitted = fitProxy(garment, fit, base);
const seated = { ...garment, positions: fitted };
const norm = transformLike(seated, base, L.height);
const p = norm.positions;
let minY = Infinity, maxY = -Infinity;
for (let i = 1; i < p.length; i += 3) { if (p[i] < minY) minY = p[i]; if (p[i] > maxY) maxY = p[i]; }
const fmt = (v: number) => `${(v * 100).toFixed(1)} cm`;
console.log(JSON.stringify({
  garment: objPath.split('/').pop(),
  hemFromFloor: fmt(minY),
  topFromFloor: fmt(maxY),
  hemToHip: fmt(minY - L.hipY),
  hip: fmt(L.hipY),
  waist: fmt(L.waistY),
  shoulder: fmt(L.shoulderY),
  crotch: fmt(L.chinY - L.headHeight * 0.0),
  landmarkKeys: Object.keys(L).filter((k) => /Y$/.test(k)),
}, null, 1));
