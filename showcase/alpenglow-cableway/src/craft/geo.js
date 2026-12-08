import * as THREE from 'three';

/**
 * SDF-beveled rounded box with meter-scale UVs and smooth edge normals.
 * Replaces bare BoxGeometry everywhere for crisp edge catchlights.
 */
export function roundedBox(w, h, d, r = 0.03, seg = 3) {
  const rad = Math.min(r, w * 0.45, h * 0.45, d * 0.45);
  const s = Math.max(1, seg);
  // Use sufficient subdivisions along axes so bevel transition is smooth
  const nx = Math.max(2, s * 2 + 1);
  const ny = Math.max(2, s * 2 + 1);
  const nz = Math.max(2, s * 2 + 1);

  const geo = new THREE.BoxGeometry(w, h, d, nx, ny, nz);
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  const uv = geo.attributes.uv;

  const hx = w * 0.5 - rad;
  const hy = h * 0.5 - rad;
  const hz = d * 0.5 - rad;

  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    // Concentrate edge vertices near the outer shell for crisp roundness
    const sx = Math.sign(v.x);
    const sy = Math.sign(v.y);
    const sz = Math.sign(v.z);
    const ax = Math.abs(v.x) / (w * 0.5 || 1);
    const ay = Math.abs(v.y) / (h * 0.5 || 1);
    const az = Math.abs(v.z) / (d * 0.5 || 1);

    if (ax > 0.65 && ax < 0.999) v.x = sx * (hx + rad * ((ax - 0.65) / 0.35));
    if (ay > 0.65 && ay < 0.999) v.y = sy * (hy + rad * ((ay - 0.65) / 0.35));
    if (az > 0.65 && az < 0.999) v.z = sz * (hz + rad * ((az - 0.65) / 0.35));

    c.set(
      Math.max(-hx, Math.min(hx, v.x)),
      Math.max(-hy, Math.min(hy, v.y)),
      Math.max(-hz, Math.min(hz, v.z))
    );
    n.subVectors(v, c);
    const len = n.length();
    if (len > 1e-6) {
      n.divideScalar(len);
      v.copy(c).addScaledVector(n, rad);
      pos.setXYZ(i, v.x, v.y, v.z);
      nor.setXYZ(i, n.x, n.y, n.z);
    }

    // Meter-scale UVs based on dominant normal axis so textures never stretch weirdly
    const nxA = Math.abs(nor.getX(i));
    const nyA = Math.abs(nor.getY(i));
    const nzA = Math.abs(nor.getZ(i));
    if (nyA >= nxA && nyA >= nzA) {
      uv.setXY(i, v.x * 0.5 + 0.5, v.z * 0.5 + 0.5);
    } else if (nxA >= nzA) {
      uv.setXY(i, v.z * 0.5 + 0.5, v.y * 0.5 + 0.5);
    } else {
      uv.setXY(i, v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    }
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Smooth turned silhouette (>= 32 radial segments default) with meter-scale UVs.
 */
export function latheProfile(pts, segs = 36, phiLength = Math.PI * 2) {
  const vecs = pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y));
  const radialSegs = Math.max(32, segs);
  const geo = new THREE.LatheGeometry(vecs, radialSegs, 0, phiLength);

  // Strip any zero-area triangles emitted at r=0 axis poles
  if (geo.index) {
    const pos = geo.attributes.position;
    const oldIdx = geo.index.array;
    const cleanIdx = [];
    for (let i = 0; i < oldIdx.length; i += 3) {
      const i0 = oldIdx[i], i1 = oldIdx[i + 1], i2 = oldIdx[i + 2];
      const ax = pos.getX(i0), ay = pos.getY(i0), az = pos.getZ(i0);
      const bx = pos.getX(i1), by = pos.getY(i1), bz = pos.getZ(i1);
      const cx = pos.getX(i2), cy = pos.getY(i2), cz = pos.getZ(i2);
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      if (nx * nx + ny * ny + nz * nz > 1e-12) {
        cleanIdx.push(i0, i1, i2);
      }
    }
    geo.setIndex(cleanIdx);
  }

  geo.computeVertexNormals();
  // Normalize UVs smoothly around circumference and height
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  let minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const spanY = Math.max(0.1, maxY - minY);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const u = (Math.atan2(z, x) / (Math.PI * 2)) + 0.5;
    const v = (y - minY) / spanY;
    uv.setXY(i, u * 2.0, v * spanY * 0.6);
  }
  return geo;
}

/**
 * Smooth arch rib (>= 32 segments) extruded with beveled rectangular cross-section.
 */
export function archRib(span, h, thick, depth, segs = 32) {
  const steps = Math.max(32, segs);
  const halfSpan = span * 0.5;
  const shape = new THREE.Shape();
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ang = Math.PI * (1 - u);
    const x = Math.cos(ang) * halfSpan;
    const y = Math.sin(ang) * h;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    const ang = Math.PI * (1 - u);
    const x = Math.cos(ang) * Math.max(0.05, halfSpan - thick);
    const y = Math.sin(ang) * Math.max(0.05, h - thick);
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: Math.min(0.025, thick * 0.15),
    bevelSize: Math.min(0.025, thick * 0.15),
    bevelSegments: 2,
    curveSegments: steps
  });
  geo.translate(0, 0, -depth * 0.5);
  geo.computeVertexNormals();
  // Normalize UVs to meter scale
  const uv = geo.attributes.uv;
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    uv.setXY(i, (pos.getX(i) + pos.getZ(i)) * 0.45, pos.getY(i) * 0.45);
  }
  return geo;
}

/**
 * True parabolic catenary tube between p0 and p1 with sag, radius r.
 */
export function catenaryTube(p0, p1, sag = 0.25, r = 0.02, steps = 28, radSegs = 10) {
  const v0 = new THREE.Vector3(...p0);
  const v1 = new THREE.Vector3(...p1);
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const p = new THREE.Vector3().lerpVectors(v0, v1, u);
    p.y -= 4 * sag * u * (1 - u);
    pts.push(p);
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  return new THREE.TubeGeometry(curve, steps, r, radSegs, false);
}

/**
 * Merge multiple BufferGeometries into a single non-indexed geometry
 * preserving position, normal, uv, and vertex patina colors.
 */
export function mergeGeos(geos) {
  const nonIndexed = geos.map((g) => {
    const ni = g.index ? g.toNonIndexed() : g.clone();
    if (!ni.attributes.normal) ni.computeVertexNormals();
    if (!ni.attributes.uv) {
      const n = ni.attributes.position.count;
      ni.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2));
    }
    return ni;
  });

  const hasColor = nonIndexed.some((g) => !!g.attributes.color);
  let totalVerts = 0;
  for (const g of nonIndexed) totalVerts += g.attributes.position.count;

  const posArr = new Float32Array(totalVerts * 3);
  const norArr = new Float32Array(totalVerts * 3);
  const uvArr = new Float32Array(totalVerts * 2);
  const colArr = hasColor ? new Float32Array(totalVerts * 3) : null;

  let offset = 0;
  for (const g of nonIndexed) {
    const n = g.attributes.position.count;
    posArr.set(g.attributes.position.array, offset * 3);
    norArr.set(g.attributes.normal.array, offset * 3);
    uvArr.set(g.attributes.uv.array, offset * 2);
    if (hasColor) {
      if (g.attributes.color) {
        colArr.set(g.attributes.color.array, offset * 3);
      } else {
        for (let i = 0; i < n; i++) {
          const idx = (offset + i) * 3;
          colArr[idx] = 0.15;
          colArr[idx + 1] = 0.1;
          colArr[idx + 2] = 0.0;
        }
      }
    }
    offset += n;
    g.dispose();
  }

  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norArr, 3));
  out.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  if (hasColor) out.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
  out.computeBoundingBox();
  out.computeBoundingSphere();
  return out;
}

/**
 * Pack vertex patina RGB = (wear, cavity, anisotropyMask) into geometry 'color' attribute.
 */
export function paintPatina(geo, opts = {}) {
  const { wear = 0.35, cavity = 0.25, aniso = 0.0, heightCav = false } = opts;
  const pos = geo.attributes.position;
  const nor = geo.attributes.normal;
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const spanY = Math.max(0.05, bb.max.y - bb.min.y);
  const spanX = Math.max(0.05, bb.max.x - bb.min.x);
  const spanZ = Math.max(0.05, bb.max.z - bb.min.z);

  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ny = nor ? nor.getY(i) : 0;

    // Exposed outer corners / upward rims carry more edge wear
    const edgeX = Math.abs(x - (bb.min.x + bb.max.x) * 0.5) / (spanX * 0.5);
    const edgeZ = Math.abs(z - (bb.min.z + bb.max.z) * 0.5) / (spanZ * 0.5);
    const hNorm = (y - bb.min.y) / spanY;
    const edgeFactor = Math.min(1, (edgeX + edgeZ) * 0.5);

    const w = Math.min(1, Math.max(0, wear * (0.4 + 0.6 * edgeFactor + 0.25 * Math.max(0, ny))));
    const cavBase = heightCav ? (1 - hNorm) * 0.85 : Math.max(0, -ny) * 0.5 + (1 - edgeFactor) * 0.3;
    const c = Math.min(1, Math.max(0, cavity * (0.4 + 0.8 * cavBase)));

    col[i * 3] = w;
    col[i * 3 + 1] = c;
    col[i * 3 + 2] = aniso;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

/**
 * 3D Signed Distance Field + Surface Nets (SD.mesh) for eroded granite boulders & non-figurative stone.
 */
export const SD = {
  sphere(x, y, z, r) {
    return Math.hypot(x, y, z) - r;
  },
  box(x, y, z, bx, by, bz) {
    const qx = Math.abs(x) - bx;
    const qy = Math.abs(y) - by;
    const qz = Math.abs(z) - bz;
    const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0));
    const inn = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
    return out + inn;
  },
  cylinder(x, y, z, r, h) {
    const dx = Math.hypot(x, z) - r;
    const dy = Math.abs(y) - h;
    return Math.min(Math.max(dx, dy), 0) + Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
  },
  smin(a, b, k = 0.25) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  },
  mesh(sdf, bounds, res = 34) {
    const [minX, minY, minZ] = bounds.min;
    const [maxX, maxY, maxZ] = bounds.max;
    const dx = (maxX - minX) / res;
    const dy = (maxY - minY) / res;
    const dz = (maxZ - minZ) / res;
    const n1 = res + 1;

    const field = new Float32Array(n1 * n1 * n1);
    const idx = (ix, iy, iz) => (iz * n1 + iy) * n1 + ix;

    // Evaluate scalar field
    for (let iz = 0; iz <= res; iz++) {
      const z = minZ + iz * dz;
      for (let iy = 0; iy <= res; iy++) {
        const y = minY + iy * dy;
        for (let ix = 0; ix <= res; ix++) {
          const x = minX + ix * dx;
          field[idx(ix, iy, iz)] = sdf(x, y, z);
        }
      }
    }

    const vertId = new Int32Array(res * res * res).fill(-1);
    const cIdx = (ix, iy, iz) => (iz * res + iy) * res + ix;
    const verts = [];
    const stepGrad = Math.min(dx, dy, dz) * 0.35;

    const corners = [
      [0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0],
      [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]
    ];
    const edges = [
      [0, 1], [2, 3], [4, 5], [6, 7],
      [0, 2], [1, 3], [4, 6], [5, 7],
      [0, 4], [1, 5], [2, 6], [3, 7]
    ];

    // Coarse 4x4x4 empty-space block test
    for (let bz = 0; bz < res; bz += 4) {
      for (let by = 0; by < res; by += 4) {
        for (let bx = 0; bx < res; bx += 4) {
          let hasNeg = false;
          let hasPos = false;
          const ex = Math.min(res, bx + 4);
          const ey = Math.min(res, by + 4);
          const ez = Math.min(res, bz + 4);
          for (let iz = bz; iz <= ez; iz++) {
            for (let iy = by; iy <= ey; iy++) {
              for (let ix = bx; ix <= ex; ix++) {
                const v = field[idx(ix, iy, iz)];
                if (v < 0) hasNeg = true;
                else hasPos = true;
              }
            }
          }
          if (!hasNeg || !hasPos) continue;

          for (let iz = bz; iz < Math.min(res, bz + 4); iz++) {
            for (let iy = by; iy < Math.min(res, by + 4); iy++) {
              for (let ix = bx; ix < Math.min(res, bx + 4); ix++) {
                let mask = 0;
                const vals = new Float32Array(8);
                for (let c = 0; c < 8; c++) {
                  const [ox, oy, oz] = corners[c];
                  const val = field[idx(ix + ox, iy + oy, iz + oz)];
                  vals[c] = val;
                  if (val < 0) mask |= 1 << c;
                }
                if (mask === 0 || mask === 255) continue;

                let sx = 0, sy = 0, sz = 0, count = 0;
                for (const [a, b] of edges) {
                  const va = vals[a];
                  const vb = vals[b];
                  if ((va < 0) === (vb < 0)) continue;
                  const t = va / (va - vb);
                  const ca = corners[a];
                  const cb = corners[b];
                  sx += ca[0] + (cb[0] - ca[0]) * t;
                  sy += ca[1] + (cb[1] - ca[1]) * t;
                  sz += ca[2] + (cb[2] - ca[2]) * t;
                  count++;
                }
                if (count === 0) continue;

                let wx = minX + (ix + sx / count) * dx;
                let wy = minY + (iy + sy / count) * dy;
                let wz = minZ + (iz + sz / count) * dz;

                // 3 Newton-Raphson surface projections along central-difference gradients
                for (let it = 0; it < 3; it++) {
                  const f0 = sdf(wx, wy, wz);
                  const gx = sdf(wx + stepGrad, wy, wz) - sdf(wx - stepGrad, wy, wz);
                  const gy = sdf(wx, wy + stepGrad, wz) - sdf(wx, wy - stepGrad, wz);
                  const gz = sdf(wx, wy, wz + stepGrad) - sdf(wx, wy, wz - stepGrad);
                  const gl2 = gx * gx + gy * gy + gz * gz;
                  if (gl2 > 1e-10) {
                    const inv = (2 * stepGrad * f0) / gl2;
                    wx -= gx * inv * 0.65;
                    wy -= gy * inv * 0.65;
                    wz -= gz * inv * 0.65;
                  }
                }

                vertId[cIdx(ix, iy, iz)] = verts.length / 3;
                verts.push(wx, wy, wz);
              }
            }
          }
        }
      }
    }

    const indices = [];
    const emitQuad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) {
        indices.push(a, c, b, a, d, c);
      } else {
        indices.push(a, b, c, a, c, d);
      }
    };

    for (let iz = 1; iz < res; iz++) {
      for (let iy = 1; iy < res; iy++) {
        for (let ix = 1; ix < res; ix++) {
          const f000 = field[idx(ix, iy, iz)];
          // X-edge along (ix, iy, iz) -> (ix+1, iy, iz)
          if (ix < res - 1) {
            const f100 = field[idx(ix + 1, iy, iz)];
            if ((f000 < 0) !== (f100 < 0)) {
              emitQuad(
                vertId[cIdx(ix, iy - 1, iz - 1)],
                vertId[cIdx(ix, iy, iz - 1)],
                vertId[cIdx(ix, iy, iz)],
                vertId[cIdx(ix, iy - 1, iz)],
                f000 < 0
              );
            }
          }
          // Y-edge
          if (iy < res - 1) {
            const f010 = field[idx(ix, iy + 1, iz)];
            if ((f000 < 0) !== (f010 < 0)) {
              emitQuad(
                vertId[cIdx(ix - 1, iy, iz - 1)],
                vertId[cIdx(ix - 1, iy, iz)],
                vertId[cIdx(ix, iy, iz)],
                vertId[cIdx(ix, iy, iz - 1)],
                f000 < 0
              );
            }
          }
          // Z-edge
          if (iz < res - 1) {
            const f001 = field[idx(ix, iy, iz + 1)];
            if ((f000 < 0) !== (f001 < 0)) {
              emitQuad(
                vertId[cIdx(ix - 1, iy - 1, iz)],
                vertId[cIdx(ix, iy - 1, iz)],
                vertId[cIdx(ix, iy, iz)],
                vertId[cIdx(ix - 1, iy, iz)],
                f000 < 0
              );
            }
          }
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // Triplanar-friendly meter UVs
    const uv = new Float32Array((verts.length / 3) * 2);
    const nor = geo.attributes.normal;
    for (let i = 0; i < verts.length / 3; i++) {
      const vx = verts[i * 3];
      const vy = verts[i * 3 + 1];
      const vz = verts[i * 3 + 2];
      const nx = Math.abs(nor.getX(i));
      const ny = Math.abs(nor.getY(i));
      const nz = Math.abs(nor.getZ(i));
      if (ny >= nx && ny >= nz) {
        uv[i * 2] = vx * 0.45;
        uv[i * 2 + 1] = vz * 0.45;
      } else if (nx >= nz) {
        uv[i * 2] = vz * 0.45;
        uv[i * 2 + 1] = vy * 0.45;
      } else {
        uv[i * 2] = vx * 0.45;
        uv[i * 2 + 1] = vy * 0.45;
      }
    }
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    paintPatina(geo, { wear: 0.42, cavity: 0.35, heightCav: true });
    return geo;
  }
};
