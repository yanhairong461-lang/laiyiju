(function () {
  // Enlarged collector proportions: 5 oversized dice (0.96) & strict 1:1:1 rounded-cube bone-china cup
  const DIE_SIZE = 0.96;
  const DIE_HALF = DIE_SIZE / 2;
  const CUP_W = 3.16;
  const CUP_H = 3.16;
  const CUP_D = 3.16;
  // Parallel side-by-side 2P spacing: center-to-center 4.60 (~0.46 cup-width gap between parallel cups)
  const DUEL_HALF_X = 2.30;

  // Inner safe cavity constraint: closedPos radius strictly inside cup wall - die diagonal half - margin
  const CLOSED_MAX_R = 0.40;
  const OPEN_MAX_R = 1.15;

  const PIP_MAP = {
    1: [[0.5, 0.5]],
    2: [[0.27, 0.27], [0.73, 0.73]],
    3: [[0.27, 0.27], [0.5, 0.5], [0.73, 0.73]],
    4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
    5: [[0.27, 0.27], [0.73, 0.27], [0.5, 0.5], [0.27, 0.73], [0.73, 0.73]],
    6: [[0.27, 0.22], [0.73, 0.22], [0.27, 0.5], [0.73, 0.5], [0.27, 0.78], [0.73, 0.78]]
  };

  // BoxGeometry material order: 0:+X(3), 1:-X(4), 2:+Y(1), 3:-Y(6), 4:+Z(2), 5:-Z(5)
  const FACE_ROTATIONS = {
    1: [0, 0],
    6: [Math.PI, 0],
    2: [-Math.PI / 2, 0],
    5: [Math.PI / 2, 0],
    3: [0, Math.PI / 2],
    4: [0, -Math.PI / 2]
  };

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  // Hardware-backed CSPRNG helpers (zero modulo bias)
  function cryptoRandomFloat() {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint32Array(1);
      window.crypto.getRandomValues(buf);
      return buf[0] / 4294967296;
    }
    return Math.random();
  }

  function cryptoRollDie() {
    if (window.crypto && typeof window.crypto.getRandomValues === 'function') {
      const buf = new Uint8Array(1);
      while (true) {
        window.crypto.getRandomValues(buf);
        if (buf[0] < 252) return (buf[0] % 6) + 1;
      }
    }
    return 1 + Math.floor(Math.random() * 6);
  }

  function cryptoRollHand(count) {
    const n = Math.max(1, count || 5);
    const out = [];
    for (let i = 0; i < n; i++) out.push(cryptoRollDie());
    return out;
  }

  // 16-round organic CSPRNG scatter with full 360° yaw & dual closed/open safe cavity coordinates
  function computeDiceLayout(count) {
    const n = Math.max(1, count || 5);
    const minDist = DIE_SIZE * 1.19; // ~1.14 keeps crisp zero-overlap spacing

    const baseAngle = cryptoRandomFloat() * Math.PI * 2;
    const useCenterSeed = n === 5 && cryptoRandomFloat() < 0.42;
    const centerIdx = useCenterSeed ? Math.floor(cryptoRandomFloat() * n) : -1;
    const ringCount = useCenterSeed ? n - 1 : n;
    let ringPos = 0;

    const nodes = [];
    for (let i = 0; i < n; i++) {
      let x, z;
      if (i === centerIdx) {
        const cr = cryptoRandomFloat() * 0.28;
        const ca = cryptoRandomFloat() * Math.PI * 2;
        x = Math.cos(ca) * cr;
        z = Math.sin(ca) * cr;
      } else {
        const slotAngle = baseAngle + (ringPos / ringCount) * Math.PI * 2 + (cryptoRandomFloat() - 0.5) * 0.92;
        ringPos += 1;
        const r = 0.52 + cryptoRandomFloat() * 0.62;
        x = Math.cos(slotAngle) * r + (cryptoRandomFloat() - 0.5) * 0.22;
        z = Math.sin(slotAngle) * r + (cryptoRandomFloat() - 0.5) * 0.22;
      }
      nodes.push({
        x,
        z,
        yaw: cryptoRandomFloat() * Math.PI * 2
      });
    }

    for (let iter = 0; iter < 16; iter++) {
      for (let i = 0; i < n; i++) {
        for (let j = i + 1; j < n; j++) {
          let dx = nodes[j].x - nodes[i].x;
          let dz = nodes[j].z - nodes[i].z;
          let d = Math.hypot(dx, dz);
          if (d < 0.0001) {
            const ang = cryptoRandomFloat() * Math.PI * 2;
            dx = Math.cos(ang);
            dz = Math.sin(ang);
            d = 1;
          }
          if (d < minDist) {
            const push = (minDist - d) * 0.56;
            const nx = dx / d;
            const nz = dz / d;
            nodes[i].x -= nx * push;
            nodes[i].z -= nz * push;
            nodes[j].x += nx * push;
            nodes[j].z += nz * push;
          }
        }
      }
      for (let i = 0; i < n; i++) {
        const dist = Math.hypot(nodes[i].x, nodes[i].z);
        if (dist > OPEN_MAX_R) {
          const s = OPEN_MAX_R / dist;
          nodes[i].x *= s;
          nodes[i].z *= s;
        }
      }
    }

    const meanX = nodes.reduce((s, p) => s + p.x, 0) / n;
    const meanZ = nodes.reduce((s, p) => s + p.z, 0) / n;
    // Small asymmetric cluster offset (within safe bounds) so formation center varies naturally
    const shiftA = cryptoRandomFloat() * Math.PI * 2;
    const shiftR = cryptoRandomFloat() * 0.14;
    const shiftX = Math.cos(shiftA) * shiftR;
    const shiftZ = Math.sin(shiftA) * shiftR;

    for (let i = 0; i < n; i++) {
      let ox = nodes[i].x - meanX + shiftX;
      let oz = nodes[i].z - meanZ + shiftZ;
      const oDist = Math.hypot(ox, oz);
      if (oDist > OPEN_MAX_R) {
        const s = OPEN_MAX_R / oDist;
        ox *= s;
        oz *= s;
      }
      const cScale = oDist > 0.001 ? Math.min(1, CLOSED_MAX_R / oDist) : 0;
      nodes[i].x = ox;
      nodes[i].z = oz;
      nodes[i].openX = ox;
      nodes[i].openZ = oz;
      nodes[i].closedX = ox * cScale;
      nodes[i].closedZ = oz * cScale;
    }

    return nodes;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function createRoundedBoxGeometry(width, height, depth, radius, segments) {
    const THREE = window.THREE;
    const segs = Math.max(2, segments || 8);
    const geom = new THREE.BoxGeometry(width, height, depth, segs, segs, segs);
    const pos = geom.attributes.position;
    const hw = width / 2;
    const hh = height / 2;
    const hd = depth / 2;
    const r = Math.min(radius, hw, hh, hd);
    const ix = hw - r;
    const iy = hh - r;
    const iz = hd - r;
    const v = new THREE.Vector3();
    const clamped = new THREE.Vector3();

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      clamped.set(
        clamp(v.x, -ix, ix),
        clamp(v.y, -iy, iy),
        clamp(v.z, -iz, iz)
      );
      v.sub(clamped);
      const len = v.length();
      if (len > 0.0001) {
        v.multiplyScalar(r / len).add(clamped);
        pos.setXYZ(i, v.x, v.y, v.z);
      }
    }
    geom.computeVertexNormals();
    return geom;
  }

  // Physical concave pip dents: cosine-profile hemispherical bowls pressed inward along each face normal
  const PIP_DENT_SCALE = 1.32; // bowl mouth wider than colored pip -> visible white porcelain rim bevel
  function pipDentAt(face, u, v, size) {
    const pips = PIP_MAP[face];
    if (!pips) return null;
    const rUv = face === 1 ? 0.175 : 0.104;
    const rd = rUv * PIP_DENT_SCALE;
    const D = size * 0.072; // ~7.2% of die edge length
    for (let i = 0; i < pips.length; i++) {
      const du = u - pips[i][0];
      const dv = v - pips[i][1];
      const d = Math.hypot(du, dv);
      if (d < rd) {
        const t = d / rd;
        return {
          depth: D * 0.5 * (1 + Math.cos(Math.PI * t)),
          slope: -D * 0.5 * Math.PI * Math.sin(Math.PI * t) / (rd * size),
          ru: d > 1e-7 ? du / d : 0,
          rv: d > 1e-7 ? dv / d : 0,
          d,
          rUv
        };
      }
    }
    return null;
  }

  function applyDiePipDents(geom, size) {
    // BoxGeometry plane order px, nx, py, ny, pz, nz === faceOrder [3, 4, 1, 6, 2, 5]
    const faceOrder = [3, 4, 1, 6, 2, 5];
    const normals = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const pos = geom.attributes.position;
    const uv = geom.attributes.uv;
    const perFace = pos.count / 6;
    for (let k = 0; k < 6; k++) {
      const n = normals[k];
      for (let i = k * perFace; i < (k + 1) * perFace; i++) {
        const dent = pipDentAt(faceOrder[k], uv.getX(i), 1 - uv.getY(i), size);
        if (!dent) continue;
        // Subtle extra pocket clearance under colored pip so Cartesian grid chords never poke through polar bowl
        const pocket = (dent.d < dent.rUv * 1.02)
          ? 0.0055 * (1 - Math.pow(dent.d / (dent.rUv * 1.02), 2))
          : 0;
        const totalDepth = dent.depth + pocket;
        pos.setXYZ(
          i,
          pos.getX(i) - n[0] * totalDepth,
          pos.getY(i) - n[1] * totalDepth,
          pos.getZ(i) - n[2] * totalDepth
        );
      }
    }
    pos.needsUpdate = true;
    geom.computeVertexNormals();
    return geom;
  }

  function createDiePipGeometries(size, radius) {
    const THREE = window.THREE;
    const H = size / 2;
    const r = Math.min(radius, H);
    const inner = H - r;
    const surfaceOffset = 0.0022;
    const rings = [0.2, 0.4, 0.6, 0.8, 1.0];
    const segs = 32;

    // Exact THREE.BoxGeometry r128 UV-to-3D basis matching faceOrder = [3, 4, 1, 6, 2, 5]
    const faces = [
      { face: 3, v0: [H, H, H], du: [0, 0, -size], dv: [0, -size, 0], n: [1, 0, 0] },
      { face: 4, v0: [-H, H, -H], du: [0, 0, size], dv: [0, -size, 0], n: [-1, 0, 0] },
      { face: 1, v0: [-H, H, -H], du: [size, 0, 0], dv: [0, 0, size], n: [0, 1, 0] },
      { face: 6, v0: [-H, -H, H], du: [size, 0, 0], dv: [0, 0, -size], n: [0, -1, 0] },
      { face: 2, v0: [-H, H, H], du: [size, 0, 0], dv: [0, -size, 0], n: [0, 0, 1] },
      { face: 5, v0: [H, H, -H], du: [-size, 0, 0], dv: [0, -size, 0], n: [0, 0, -1] }
    ];

    const redPos = [];
    const redNorm = [];
    const redCol = [];
    const bluePos = [];
    const blueNorm = [];
    const blueCol = [];

    const projectToRounded = (f, u, v, shade) => {
      const px = f.v0[0] + f.du[0] * u + f.dv[0] * v;
      const py = f.v0[1] + f.du[1] * u + f.dv[1] * v;
      const pz = f.v0[2] + f.du[2] * u + f.dv[2] * v;
      const cx = clamp(px, -inner, inner);
      const cy = clamp(py, -inner, inner);
      const cz = clamp(pz, -inner, inner);
      const dx = px - cx;
      const dy = py - cy;
      const dz = pz - cz;
      const len = Math.hypot(dx, dy, dz) || 1;
      const nx = dx / len;
      const ny = dy / len;
      const nz = dz / len;
      let bx = cx + nx * r;
      let by = cy + ny * r;
      let bz = cz + nz * r;
      let mx = nx, my = ny, mz = nz;
      // Follow the physical concave dent so the colored pip lines the bottom of the bowl
      const dent = pipDentAt(f.face, u, v, size);
      if (dent) {
        bx -= f.n[0] * dent.depth;
        by -= f.n[1] * dent.depth;
        bz -= f.n[2] * dent.depth;
        const rx = (f.du[0] * dent.ru + f.dv[0] * dent.rv) / size;
        const ry = (f.du[1] * dent.ru + f.dv[1] * dent.rv) / size;
        const rz = (f.du[2] * dent.ru + f.dv[2] * dent.rv) / size;
        mx += rx * dent.slope;
        my += ry * dent.slope;
        mz += rz * dent.slope;
        const ml = Math.hypot(mx, my, mz) || 1;
        mx /= ml; my /= ml; mz /= ml;
      }
      return [bx + mx * surfaceOffset, by + my * surfaceOffset, bz + mz * surfaceOffset, mx, my, mz, shade];
    };

    const pushTri = (posArr, normArr, colArr, a, b, c, flip) => {
      const p1 = flip ? c : b;
      const p2 = flip ? b : c;
      posArr.push(a[0], a[1], a[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2]);
      normArr.push(a[3], a[4], a[5], p1[3], p1[4], p1[5], p2[3], p2[4], p2[5]);
      colArr.push(a[6], a[6], a[6], p1[6], p1[6], p1[6], p2[6], p2[6], p2[6]);
    };

    faces.forEach((f) => {
      const cx = f.du[1] * f.dv[2] - f.du[2] * f.dv[1];
      const cy = f.du[2] * f.dv[0] - f.du[0] * f.dv[2];
      const cz = f.du[0] * f.dv[1] - f.du[1] * f.dv[0];
      const flip = (cx * f.n[0] + cy * f.n[1] + cz * f.n[2]) < 0;

      const isOne = f.face === 1;
      const rUv = isOne ? 0.175 : 0.104;
      const posArr = isOne ? redPos : bluePos;
      const normArr = isOne ? redNorm : blueNorm;
      const colArr = isOne ? redCol : blueCol;
      const pips = PIP_MAP[f.face] || [];

      pips.forEach(([pu, pv]) => {
        const center = projectToRounded(f, pu, pv, 1.0);
        const ringVerts = rings.map((rf) => {
          const shade = rf <= 0.45 ? 1.0 : lerp(1.0, isOne ? 0.72 : 0.65, Math.pow((rf - 0.45) / 0.55, 1.35));
          const verts = [];
          for (let s = 0; s < segs; s++) {
            const ang = (s / segs) * Math.PI * 2;
            const u = pu + Math.cos(ang) * rUv * rf;
            const v = pv + Math.sin(ang) * rUv * rf;
            verts.push(projectToRounded(f, u, v, shade));
          }
          return verts;
        });

        const innerRing = ringVerts[0];
        for (let s = 0; s < segs; s++) {
          const sNext = (s + 1) % segs;
          pushTri(posArr, normArr, colArr, center, innerRing[s], innerRing[sNext], flip);
        }

        for (let ri = 0; ri < ringVerts.length - 1; ri++) {
          const r0 = ringVerts[ri];
          const r1 = ringVerts[ri + 1];
          for (let s = 0; s < segs; s++) {
            const sNext = (s + 1) % segs;
            pushTri(posArr, normArr, colArr, r0[s], r1[s], r1[sNext], flip);
            pushTri(posArr, normArr, colArr, r0[s], r1[sNext], r0[sNext], flip);
          }
        }
      });
    });

    const buildGeo = (posArr, normArr, colArr) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(colArr, 3));
      return geo;
    };

    return {
      redGeo: buildGeo(redPos, redNorm, redCol),
      blueGeo: buildGeo(bluePos, blueNorm, blueCol)
    };
  }

  function buildRoundedSquareRing(halfW, cornerR, segsSide, segsCorner) {
    const hw = Math.max(0.0005, halfW);
    const cr = clamp(cornerR, 0, hw);
    const flat = Math.max(0, hw - cr);
    const ns = Math.max(2, segsSide || 6);
    const nc = Math.max(4, segsCorner || 10);
    const pts = [];

    const pushEdge = (x0, z0, x1, z1, nx, nz) => {
      for (let s = 0; s < ns; s++) {
        const t = s / ns;
        pts.push({ x: lerp(x0, x1, t), z: lerp(z0, z1, t), nx, nz });
      }
    };
    const pushArc = (ox, oz, a0) => {
      for (let s = 0; s < nc; s++) {
        const a = a0 + (s / nc) * (Math.PI * 0.5);
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        pts.push({ x: ox + ca * cr, z: oz + sa * cr, nx: ca, nz: sa });
      }
    };

    pushEdge(hw, -flat, hw, flat, 1, 0);
    pushArc(flat, flat, 0);
    pushEdge(flat, hw, -flat, hw, 0, 1);
    pushArc(-flat, flat, Math.PI * 0.5);
    pushEdge(-hw, flat, -hw, -flat, -1, 0);
    pushArc(-flat, -flat, Math.PI);
    pushEdge(-flat, -hw, flat, -hw, 0, -1);
    pushArc(flat, -flat, Math.PI * 1.5);
    return pts;
  }

  // Single watertight one-piece 1:1:1 rounded-cube porcelain cup (plump outer corners + 180° rounded rim bevel + matching ceramic inner cavity)
  function createSeamlessHollowCupGeometry(width, height, depth) {
    const THREE = window.THREE;
    const hwOut = width * 0.5;          // 1.58 (strict 1:1:1 with height = 3.16)
    const yBot = -0.03;                 // grounded contact on velvet
    const yTop = height - 0.03;         // 3.13 (yTop - yBot === 3.16 === width === depth)
    const rTop = 0.56;                  // plump chubby rounded top shoulder
    const crOut = 0.62;                 // plump rounded vertical corners (~20% of side)

    const wallThick = width * 0.112;    // ~0.354m (~11.2% wall thickness)
    const hwIn = hwOut - wallThick;     // ~1.226m
    const crIn = 0.48;                  // generous smooth rounded inner corners (zero harsh square seams)
    const rLip = wallThick * 0.5;       // ~0.177m semicircular rounded mouth bevel
    const hwMid = (hwOut + hwIn) * 0.5;
    const yLipCenter = yBot + rLip;     // ~0.147m

    // Inner ceiling at 2.10m (1:1 rounded-cube cavity proportions, 0.14m below embedded card roots at 2.24m -> zero poke-through!)
    const yInnerTop = height - 1.06;    // 2.10m
    const rCeil = 0.42;
    const yCeilStart = yInnerTop - rCeil;
    const hwInTop = hwIn - 0.06;          // gentle ceramic slip-cast draft taper

    const segsSide = 6;
    const segsCorner = 10;
    const stations = [];

    // 1) Outer top flat roof rings (center apex added separately)
    const roofHw = hwOut - rTop;
    const roofCr = Math.min(roofHw, 0.30);
    [0.34, 0.68, 1.0].forEach((sc) => {
      stations.push({ hw: roofHw * sc, cr: roofCr * sc, y: yTop, nr: 0, ny: 1, part: 'outer', depthT: 0 });
    });

    // 2) Outer top rounded shoulder
    const nTop = 10;
    for (let j = 1; j <= nTop; j++) {
      const th = (j / nTop) * (Math.PI * 0.5);
      const st = Math.sin(th);
      const ct = Math.cos(th);
      stations.push({
        hw: roofHw + rTop * st,
        cr: lerp(roofCr, crOut, st),
        y: (yTop - rTop) + rTop * ct,
        nr: st,
        ny: ct,
        part: 'outer',
        depthT: 0
      });
    }

    // 3) Outer vertical porcelain wall
    const nOutWall = 7;
    const yShoulderBot = yTop - rTop;
    for (let j = 1; j <= nOutWall; j++) {
      const t = j / nOutWall;
      stations.push({
        hw: hwOut,
        cr: crOut,
        y: lerp(yShoulderBot, yLipCenter, t),
        nr: 1,
        ny: 0,
        part: 'outer',
        depthT: 0
      });
    }

    // 4) Lush 180° semicircular bottom mouth rim bevel (seamless outer -> inner wrap)
    const nLip = 14;
    for (let j = 1; j <= nLip; j++) {
      const phi = (j / nLip) * Math.PI;
      const cp = Math.cos(phi);
      const sp = Math.sin(phi);
      const blend = (1 - cp) * 0.5;
      stations.push({
        hw: hwMid + rLip * cp,
        cr: lerp(crOut, crIn, blend),
        y: yLipCenter - rLip * sp,
        nr: cp,
        ny: -sp,
        part: phi < Math.PI * 0.45 ? 'outerLip' : 'innerLip',
        lipBlend: blend,
        depthT: 0
      });
    }

    // 5) Smooth rounded inner porcelain wall
    const nInWall = 7;
    const dHw = hwInTop - hwIn;
    const dY = yCeilStart - yLipCenter;
    const inLen = Math.hypot(dY, dHw);
    const inNr = -dY / inLen;
    const inNy = dHw / inLen; // slight negative Y normal component from draft taper
    for (let j = 1; j <= nInWall; j++) {
      const t = j / nInWall;
      const yy = lerp(yLipCenter, yCeilStart, t);
      stations.push({
        hw: lerp(hwIn, hwInTop, t),
        cr: lerp(crIn, crIn + 0.04, t),
        y: yy,
        nr: inNr,
        ny: inNy,
        part: 'inner',
        depthT: clamp((yy - yLipCenter) / (yInnerTop - yLipCenter), 0, 1)
      });
    }

    // 6) Smooth rounded inner ceiling dome fillet
    const nCeil = 9;
    const ceilInnerHw = hwInTop - rCeil;
    for (let j = 1; j <= nCeil; j++) {
      const psi = (j / nCeil) * (Math.PI * 0.5);
      const cp = Math.cos(psi);
      const sp = Math.sin(psi);
      const yy = yCeilStart + rCeil * sp;
      stations.push({
        hw: ceilInnerHw + rCeil * cp,
        cr: lerp(crIn + 0.04, Math.min(ceilInnerHw + rCeil * cp, 0.54), sp),
        y: yy,
        nr: -cp,
        ny: -sp,
        part: 'inner',
        depthT: clamp((yy - yLipCenter) / (yInnerTop - yLipCenter), 0, 1)
      });
    }

    // 7) Inner ceiling cap rings (center apex added separately)
    const capCr = Math.min(ceilInnerHw, 0.50);
    [0.66, 0.32].forEach((sc) => {
      stations.push({
        hw: ceilInnerHw * sc,
        cr: capCr * sc,
        y: yInnerTop,
        nr: 0,
        ny: -1,
        part: 'inner',
        depthT: 1
      });
    });

    const positions = [];
    const normals = [];
    const colors = [];
    const indices = [];

    const pushVertex = (x, y, z, nx, ny, nz, st) => {
      positions.push(x, y, z);
      const nLen = Math.hypot(nx, ny, nz) || 1;
      normals.push(nx / nLen, ny / nLen, nz / nLen);

      let r = 1.0, g = 1.0, b = 1.0;
      if (st.part === 'outer' || st.part === 'outerLip') {
        // Subtle warm bottom grounding only; real 3:1 studio light sculpts sides naturally
        const skirtFade = st.part === 'outerLip' ? (1 - st.lipBlend * 1.4) : 1.0;
        if (y < height * 0.24 && skirtFade > 0) {
          const t = clamp((height * 0.24 - y) / (height * 0.24), 0, 1) * clamp(skirtFade, 0, 1);
          const s = t * t * (3 - 2 * t);
          r = lerp(1.0, 0.95, s);
          g = lerp(1.0, 0.948, s);
          b = lerp(1.0, 0.945, s);
        }
      } else {
        // Warm cream ceramic interior cavity depth gradient
        const d = st.depthT || 0;
        const soft = d * d * (3 - 2 * d);
        const atten = lerp(0.98, 0.85, soft);
        r = atten;
        g = atten * 0.996;
        b = atten * 0.99;
      }
      colors.push(r, g, b);
    };

    // Vertex 0: Outer top roof center apex
    pushVertex(0, yTop, 0, 0, 1, 0, { part: 'outer', depthT: 0 });

    let ringN = 0;
    const ringStarts = [];
    for (let s = 0; s < stations.length; s++) {
      const st = stations[s];
      const ring = buildRoundedSquareRing(st.hw, st.cr, segsSide, segsCorner);
      if (s === 0) ringN = ring.length;
      ringStarts.push(positions.length / 3);
      for (let k = 0; k < ringN; k++) {
        const pt = ring[k];
        pushVertex(pt.x, st.y, pt.z, st.nr * pt.nx, st.ny, st.nr * pt.nz, st);
      }
    }

    // Final vertex: Inner ceiling center apex
    const ceilApexIdx = positions.length / 3;
    pushVertex(0, yInnerTop, 0, 0, -1, 0, { part: 'inner', depthT: 1 });

    // Top roof fan (CCW outward +Y)
    const firstRing = ringStarts[0];
    for (let k = 0; k < ringN; k++) {
      const kNext = (k + 1) % ringN;
      indices.push(0, firstRing + kNext, firstRing + k);
    }

    // Quad strips across all profile stations (exact CCW front-face winding on both exterior & interior!)
    let splitStation = stations.findIndex((st) => st.part === 'innerLip' || st.part === 'inner');
    if (splitStation < 1) splitStation = stations.length - 1;
    let outerIndexCount = 0;

    for (let s = 0; s < stations.length - 1; s++) {
      const r0 = ringStarts[s];
      const r1 = ringStarts[s + 1];
      for (let k = 0; k < ringN; k++) {
        const kNext = (k + 1) % ringN;
        const a = r0 + k;
        const b = r0 + kNext;
        const c = r1 + k;
        const d = r1 + kNext;
        indices.push(a, b, c, b, d, c);
      }
      if (s === splitStation - 1) {
        outerIndexCount = indices.length;
      }
    }

    // Inner ceiling fan (CCW downward -Y out of the open mouth)
    const lastRing = ringStarts[stations.length - 1];
    for (let k = 0; k < ringN; k++) {
      const kNext = (k + 1) % ringN;
      indices.push(ceilApexIdx, lastRing + k, lastRing + kNext);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(positions), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(normals), 3));
    geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(colors), 3));
    geo.setIndex(indices);
    geo.addGroup(0, outerIndexCount, 0);
    geo.addGroup(outerIndexCount, indices.length - outerIndexCount, 1);
    return geo;
  }

  function makeRoundedTriangleShape(points, cornerRadius) {
    const THREE = window.THREE;
    const shape = new THREE.Shape();
    const n = points.length;

    for (let i = 0; i < n; i++) {
      const prev = points[(i - 1 + n) % n];
      const curr = points[i];
      const next = points[(i + 1) % n];

      const v1x = prev[0] - curr[0];
      const v1y = prev[1] - curr[1];
      const len1 = Math.hypot(v1x, v1y);
      const u1x = v1x / len1;
      const u1y = v1y / len1;

      const v2x = next[0] - curr[0];
      const v2y = next[1] - curr[1];
      const len2 = Math.hypot(v2x, v2y);
      const u2x = v2x / len2;
      const u2y = v2y / len2;

      const r = Math.min(cornerRadius, len1 * 0.36, len2 * 0.36);
      const sx = curr[0] + u1x * r;
      const sy = curr[1] + u1y * r;
      const ex = curr[0] + u2x * r;
      const ey = curr[1] + u2y * r;

      if (i === 0) shape.moveTo(sx, sy);
      else shape.lineTo(sx, sy);
      shape.quadraticCurveTo(curr[0], curr[1], ex, ey);
    }
    shape.closePath();
    return shape;
  }

  function makeStudioBackdropTexture() {
    const THREE = window.THREE;
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    ctx.fillStyle = '#030c24';
    ctx.fillRect(0, 0, size, size);

    const grad = ctx.createRadialGradient(
      size * 0.5, size * 0.44, size * 0.04,
      size * 0.5, size * 0.48, size * 0.60
    );
    grad.addColorStop(0, '#123f9c');
    grad.addColorStop(0.46, '#08205c');
    grad.addColorStop(1, '#030c24');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  // Fast per-pixel ImageData velvet generator (60x faster than fillRect loops)
  function makeVelvetTextures() {
    const THREE = window.THREE;
    const size = 512;
    const cColor = document.createElement('canvas');
    cColor.width = size;
    cColor.height = size;
    const ctx = cColor.getContext('2d');
    const colImg = ctx.createImageData(size, size);
    const colData = colImg.data;

    const cBump = document.createElement('canvas');
    cBump.width = size;
    cBump.height = size;
    const bCtx = cBump.getContext('2d');
    const bmpImg = bCtx.createImageData(size, size);
    const bmpData = bmpImg.data;

    // Fast deterministic Xorshift32 PRNG
    let seed = 0x5f3759df;
    let p = 0;
    for (let y = 0; y < size; y++) {
      // Subtle low-frequency horizontal luster drift
      const luster = Math.sin((y / size) * Math.PI * 2) * 3.5;
      for (let x = 0; x < size; x++) {
        seed ^= seed << 13;
        seed ^= seed >>> 17;
        seed ^= seed << 5;
        const n = (seed >>> 0) / 4294967296;

        // Diagonal twill weave + brushed micro-nap variation
        const twill = ((x + y) & 7);
        const twillMod = twill < 2 ? 7.5 : (twill === 4 || twill === 5 ? -6.0 : 0);
        const nap = Math.sin((x * 0.23 - y * 0.11)) * 2.4;
        const grain = (n - 0.5) * 24.0;
        const delta = twillMod + nap + grain + luster;

        let r = 12 + delta * 0.42;
        let g = 47 + delta * 0.68;
        let b = 122 + delta * 1.12;
        colData[p] = r < 0 ? 0 : r > 255 ? 255 : r | 0;
        colData[p + 1] = g < 0 ? 0 : g > 255 ? 255 : g | 0;
        colData[p + 2] = b < 0 ? 0 : b > 255 ? 255 : b | 0;
        colData[p + 3] = 255;

        let bv = 128 + twillMod * 3.8 + grain * 3.4;
        bv = bv < 12 ? 12 : bv > 246 ? 246 : bv | 0;
        bmpData[p] = bv;
        bmpData[p + 1] = bv;
        bmpData[p + 2] = bv;
        bmpData[p + 3] = 255;
        p += 4;
      }
    }

    ctx.putImageData(colImg, 0, 0);
    bCtx.putImageData(bmpImg, 0, 0);

    const setup = (canvas, isSRGB) => {
      const tex = new THREE.CanvasTexture(canvas);
      tex.wrapS = THREE.RepeatWrapping;
      tex.wrapT = THREE.RepeatWrapping;
      tex.repeat.set(6, 6);
      tex.anisotropy = 8;
      if (isSRGB) tex.encoding = THREE.sRGBEncoding;
      return tex;
    };

    return {
      map: setup(cColor, true),
      bumpMap: setup(cBump, false)
    };
  }

  // Smooth royal-cobalt center (#0f3894) -> deep dark navy edges (#030d28) vignette
  function makeTableVignetteTexture() {
    const THREE = window.THREE;
    const size = 512;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.06, size / 2, size / 2, size * 0.5);
    g.addColorStop(0.0, 'rgba(3, 10, 32, 0.0)');
    g.addColorStop(0.28, 'rgba(3, 10, 32, 0.14)');
    g.addColorStop(0.60, 'rgba(3, 10, 32, 0.58)');
    g.addColorStop(1.0, 'rgba(3, 10, 32, 0.90)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeBrushedMetalBump() {
    const THREE = window.THREE;
    const w = 256;
    const h = 256;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y++) {
      const v = 112 + Math.floor(Math.random() * 32);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, w, 1);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 3);
    return tex;
  }

  // Front champagne-gold metallic plaque engraved with「来一局」
  function makePlaqueTexture() {
    const THREE = window.THREE;
    const w = 512;
    const h = 192;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#d9ab4e');
    grad.addColorStop(0.35, '#f3d282');
    grad.addColorStop(0.65, '#e6be68');
    grad.addColorStop(1, '#c49338');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle horizontal brushed sheen lines
    for (let y = 0; y < h; y += 2) {
      const alpha = Math.random() * 0.08;
      ctx.fillStyle = Math.random() > 0.5 ? `rgba(255,248,220,${alpha})` : `rgba(80,50,10,${alpha})`;
      ctx.fillRect(0, y, w, 1);
    }

    // Fine inset engraved border + delicate inner champagne-gold bevel highlight
    ctx.strokeStyle = 'rgba(72, 46, 12, 0.55)';
    ctx.lineWidth = 6;
    roundRectPath(ctx, 14, 14, w - 28, h - 28, 22);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255, 244, 206, 0.62)';
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, 24, 24, w - 48, h - 48, 16);
    ctx.stroke();

    // Engraved corner rivets
    [[34, h / 2], [w - 34, h / 2]].forEach(([rx, ry]) => {
      ctx.fillStyle = 'rgba(92, 60, 14, 0.72)';
      ctx.beginPath();
      ctx.arc(rx, ry, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(255, 244, 204, 0.55)';
      ctx.beginPath();
      ctx.arc(rx - 2, ry - 2, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });

    // Crisp engraved「来一局」lettering (no extra English or subtitle)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 88px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", serif';
    // Subtle lower-right bevel highlight
    ctx.fillStyle = 'rgba(255, 246, 214, 0.55)';
    ctx.fillText('来一局', w / 2 + 2, h / 2 + 3);
    // Deep dark-bronze engraved ink
    ctx.fillStyle = '#3b2408';
    ctx.fillText('来一局', w / 2, h / 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  function makeGoldDustTexture() {
    const THREE = window.THREE;
    const size = 64;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, 1, size / 2, size / 2, size / 2);
    g.addColorStop(0, 'rgba(255, 238, 192, 1)');
    g.addColorStop(0.35, 'rgba(240, 200, 117, 0.45)');
    g.addColorStop(1, 'rgba(240, 200, 117, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeWalnutTexture() {
    const THREE = window.THREE;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#3a2114';
    ctx.fillRect(0, 0, 512, 256);

    for (let y = 0; y < 256; y += 2) {
      const band = Math.sin(y * 0.13) * 18 + Math.sin(y * 0.29) * 10 + Math.cos(y * 0.05) * 9;
      const r = clamp(76 + band, 34, 122);
      const g = clamp(42 + band * 0.55, 16, 70);
      const b = clamp(24 + band * 0.34, 8, 40);
      ctx.fillStyle = `rgb(${r | 0},${g | 0},${b | 0})`;
      ctx.fillRect(0, y, 512, 2);
    }

    ctx.lineWidth = 2;
    for (let k = 0; k < 24; k++) {
      const baseY = (k / 24) * 256;
      ctx.strokeStyle = k % 3 === 0 ? 'rgba(150, 92, 52, 0.26)' : 'rgba(28, 12, 5, 0.4)';
      ctx.beginPath();
      for (let x = 0; x <= 512; x += 16) {
        const y = baseY + Math.sin(x * 0.018 + k * 1.1) * 7;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(6, 1);
    tex.anisotropy = 4;
    tex.encoding = THREE.sRGBEncoding;
    return tex;
  }

  function makeDieFaceTextures(face) {
    const THREE = window.THREE;
    const size = 512;
    const cColor = document.createElement('canvas');
    cColor.width = size;
    cColor.height = size;
    const g = cColor.getContext('2d');

    const cBump = document.createElement('canvas');
    cBump.width = size;
    cBump.height = size;
    const b = cBump.getContext('2d');

    // Neutral-clean porcelain face gradient (multiplied by bone-china material color #F4EFE6)
    const baseGrad = g.createRadialGradient(size * 0.42, size * 0.38, size * 0.08, size * 0.5, size * 0.5, size * 0.76);
    baseGrad.addColorStop(0, '#ffffff');
    baseGrad.addColorStop(0.68, '#fbfaf7');
    baseGrad.addColorStop(1, '#efede8');
    g.fillStyle = baseGrad;
    g.fillRect(0, 0, size, size);

    g.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    g.lineWidth = 10;
    roundRectPath(g, 18, 18, size - 36, size - 36, 54);
    g.stroke();

    g.strokeStyle = 'rgba(60, 64, 76, 0.12)';
    g.lineWidth = 6;
    roundRectPath(g, 6, 6, size - 12, size - 12, 60);
    g.stroke();

    b.fillStyle = '#d4d4d4';
    b.fillRect(0, 0, size, size);

    const isOne = face === 1;
    const r = isOne ? size * 0.175 : size * 0.104;
    const pips = PIP_MAP[face] || PIP_MAP[1];

    pips.forEach(([px, py]) => {
      const cx = px * size;
      const cy = py * size;

      // Delicate inner-seam AO keeping white porcelain pit-mouth chamfer pure and glossy
      const rim = g.createRadialGradient(cx, cy, r * 0.94, cx, cy, r * 1.08);
      rim.addColorStop(0, 'rgba(24, 32, 52, 0.10)');
      rim.addColorStop(1, 'rgba(24, 32, 52, 0)');
      g.fillStyle = rim;
      g.beginPath();
      g.arc(cx, cy, r * 1.08, 0, Math.PI * 2);
      g.fill();

      // Deepen underlying painted pip so zero milky ring peeks around 3D pip meshes
      const pg = g.createRadialGradient(cx + r * 0.14, cy + r * 0.16, r * 0.08, cx, cy, r);
      if (isOne) {
        pg.addColorStop(0, '#D02018');
        pg.addColorStop(0.65, '#B01610');
        pg.addColorStop(1, '#7A0B05');
      } else {
        pg.addColorStop(0, '#0D1E45');
        pg.addColorStop(0.65, '#0B1A3D');
        pg.addColorStop(1, '#050D22');
      }
      g.fillStyle = pg;
      g.beginPath();
      g.arc(cx, cy, r, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = 'rgba(0, 0, 0, 0.32)';
      g.lineWidth = 4;
      g.beginPath();
      g.arc(cx, cy, r * 0.94, Math.PI * 0.95, Math.PI * 1.65);
      g.stroke();

      const bg = b.createRadialGradient(cx, cy, r * 0.12, cx, cy, r * 1.08);
      bg.addColorStop(0, '#080808');
      bg.addColorStop(0.68, '#282828');
      bg.addColorStop(0.92, '#b0b0b0');
      bg.addColorStop(1, '#d4d4d4');
      b.fillStyle = bg;
      b.beginPath();
      b.arc(cx, cy, r * 1.08, 0, Math.PI * 2);
      b.fill();
    });

    // Analytic 256x256 tangent-space normalMap for razor-sharp concave bowl rim highlights
    const nSize = 256;
    const cNorm = document.createElement('canvas');
    cNorm.width = nSize;
    cNorm.height = nSize;
    const nCtx = cNorm.getContext('2d');
    const img = nCtx.createImageData(nSize, nSize);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 128;
      data[i + 1] = 128;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }
    const rN = (isOne ? 0.175 : 0.104) * nSize * 1.34;
    const rNCeil = Math.ceil(rN);
    pips.forEach(([px, py]) => {
      const cx = px * nSize;
      const cy = py * nSize;
      const x0 = Math.max(0, Math.floor(cx - rNCeil));
      const x1 = Math.min(nSize - 1, Math.ceil(cx + rNCeil));
      const y0 = Math.max(0, Math.floor(cy - rNCeil));
      const y1 = Math.min(nSize - 1, Math.ceil(cy + rNCeil));
      for (let y = y0; y <= y1; y++) {
        const dy = y - cy;
        for (let x = x0; x <= x1; x++) {
          const dx = x - cx;
          const d = Math.hypot(dx, dy);
          const t = d / rN;
          if (t > 0.001 && t < 1) {
            const sinT = 0.68 * Math.sin(Math.PI * t);
            const cosT = Math.sqrt(Math.max(0.05, 1 - sinT * sinT));
            const ux = dx / d;
            const uy = dy / d;
            const nx = -ux * sinT;
            const ny = uy * sinT;
            const nz = cosT;
            const idx = (y * nSize + x) * 4;
            data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
            data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
            data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
            data[idx + 3] = 255;
          }
        }
      }
    });
    nCtx.putImageData(img, 0, 0);

    const map = new THREE.CanvasTexture(cColor);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 4;

    const normalMap = new THREE.CanvasTexture(cNorm);
    normalMap.anisotropy = 4;
    return { map, normalMap };
  }

  function makeCardTexture(isHeart) {
    const THREE = window.THREE;
    const w = 512;
    const h = 768;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');

    // Crisp white lamb-fat porcelain card with clean neutral-cool directional shading
    const grad = ctx.createLinearGradient(
      isHeart ? w * 0.92 : w * 0.08, h * 0.05,
      isHeart ? w * 0.12 : w * 0.88, h * 0.95
    );
    grad.addColorStop(0, '#fcfbfa');
    grad.addColorStop(0.52, '#f6f5f1');
    grad.addColorStop(1, '#e3e6ee');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Subtle soft shadow pool in the lower-inner corner behind the pawn
    const innerShade = ctx.createRadialGradient(
      isHeart ? w * 0.18 : w * 0.82, h * 0.78, w * 0.06,
      isHeart ? w * 0.18 : w * 0.82, h * 0.78, w * 0.72
    );
    innerShade.addColorStop(0, 'rgba(24, 30, 48, 0.24)');
    innerShade.addColorStop(1, 'rgba(24, 30, 48, 0)');
    ctx.fillStyle = innerShade;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#e6be68';
    ctx.lineWidth = 18;
    roundRectPath(ctx, 20, 20, w - 40, h - 40, 34);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(230, 190, 104, 0.55)';
    ctx.lineWidth = 4;
    roundRectPath(ctx, 42, 42, w - 84, h - 84, 22);
    ctx.stroke();

    // Outer upper-corner debossed suit emblem matching reference (left card upper-left ♠, right card upper-right ♥)
    const sx = isHeart ? w * 0.73 : w * 0.27;
    const sy = h * 0.27;
    const glyph = isHeart ? '♥' : '♠';
    ctx.save();
    ctx.translate(sx, sy);
    ctx.font = 'bold 215px "Georgia", "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // Subtle warm-white lower-right rim highlight for recessed porcelain feel
    ctx.fillStyle = 'rgba(255, 250, 240, 0.55)';
    ctx.fillText(glyph, 3, 4);

    // Main suit with soft dark upper-left inner bevel depth
    ctx.fillStyle = isHeart ? '#d9431a' : '#0d1d3a';
    ctx.shadowColor = 'rgba(6, 12, 28, 0.32)';
    ctx.shadowBlur = 6;
    ctx.shadowOffsetX = -2;
    ctx.shadowOffsetY = -2;
    ctx.fillText(glyph, 0, 0);
    ctx.restore();

    const tex = new THREE.CanvasTexture(canvas);
    tex.encoding = THREE.sRGBEncoding;
    tex.anisotropy = 4;
    return tex;
  }

  function makeShadowDiscTexture(opacity) {
    const THREE = window.THREE;
    const size = 256;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    const g = ctx.createRadialGradient(size / 2, size / 2, size * 0.08, size / 2, size / 2, size * 0.49);
    g.addColorStop(0, `rgba(2, 7, 18, ${opacity})`);
    g.addColorStop(0.5, `rgba(2, 7, 18, ${(opacity * 0.46).toFixed(3)})`);
    g.addColorStop(1, 'rgba(2, 7, 18, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    return new THREE.CanvasTexture(c);
  }

  function buildStudioEnvironment(renderer) {
    const THREE = window.THREE;
    const pmrem = new THREE.PMREMGenerator(renderer);
    pmrem.compileEquirectangularShader();

    // High-contrast studio environment with dark slate-blue backdrop, left/top HDR softboxes, and right-side negative fill flag
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x141b2b);

    const addStrip = (w, h, r, g, b, pos, lookAt) => {
      const col = new THREE.Color();
      col.setRGB(r, g, b);
      const mat = new THREE.MeshBasicMaterial({ color: col });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      mesh.position.set(pos[0], pos[1], pos[2]);
      mesh.lookAt(lookAt[0], lookAt[1], lookAt[2]);
      envScene.add(mesh);
    };

    addStrip(26, 26, 0.05, 0.11, 0.26, [0, -10, 0], [0, 0, 0]);          // Deep royal-blue velvet bottom bounce
    addStrip(13, 2.2, 10, 9.9, 9.7, [-4.8, 11.2, 2.6], [0, 0.8, 0]);    // Overhead top-left pure-white HDR softbox
    addStrip(2.4, 13, 10, 9.9, 9.7, [-10.8, 4.2, 4.8], [0, 1.2, 0]);    // Front-left vertical pure-white HDR softbox
    addStrip(11, 2.0, 9.5, 9.5, 9.6, [-2.2, 10.4, -9.5], [0, 1.2, 0]);  // Upper-rear-left pure-white HDR rim softbox
    // Right-side dark Negative Fill Flag (#0d1322) deepens +X shadow face cleanly without washing it flat
    const negCol = new THREE.Color(0x0d1322).convertSRGBToLinear();
    addStrip(22, 20, negCol.r, negCol.g, negCol.b, [9.0, 2.8, 1.0], [0, 1.2, 0]);

    const rt = pmrem.fromScene(envScene, 0.015);
    pmrem.dispose();
    return rt.texture;
  }

  class PorcelainDice3D {
    constructor(mountEl, stateRef, onGuideUpdate, onLost, onProgress, onOppPosUpdate) {
      const THREE = window.THREE;
      this.mountEl = mountEl;
      this.state = stateRef;
      this.onGuideUpdate = onGuideUpdate;
      this.onOppPosUpdate = onOppPosUpdate || null;
      this.onLost = onLost;
      this.onProgress = onProgress || (() => {});
      this.running = true;
      this.rafId = 0;
      this.time = 0;
      this.lastTs = performance.now();

      this.smoothOpen = stateRef.isRevealed ? 1 : (stateRef.peekProgress || 0);
      this.smoothPeek = this.smoothOpen;
      this.smoothTilt = 0;
      this.smoothReveal = stateRef.isRevealed ? 1 : 0;
      this.revealAnim = stateRef.isRevealed ? 1 : 0;
      this.oppRevealAnim = stateRef.dualReveal ? 1 : 0;
      this.closeBounce = 0;
      this._wasLifted = false;
      this.smoothDuel = stateRef.duelMode ? 1 : 0;
      this.smoothDualReveal = stateRef.dualReveal ? 1 : 0;
      this.smoothOppPeek = stateRef.oppPeek || 0;
      this.shakeAmp = 0;
      this.oppShakeAmp = 0;
      this.selfPokeAmp = 0;
      this.oppPokeAmp = 0;
      this.scatterAnim = 0;
      this._guideVec = new THREE.Vector3();
      this._lastGuideX = -999;
      this._lastGuideY = -999;
      this._oppVec = new THREE.Vector3();
      this._lastOppX = -999;
      this._lastOppY = -999;
      this._lastOppVis = false;
      this._raycaster = new THREE.Raycaster();
      this._ndcVec = new THREE.Vector2();
      this._oppNdc = new THREE.Vector2(0.62, 0.42);
      this._oppTablePlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.15);
      this._oppAnchorPos = new THREE.Vector3(-DUEL_HALF_X, 0, 0);
      this._oppAnchorDirty = false;
      this.camState = 'solo';
      this.curCamPos = new THREE.Vector3();
      this.curCamLookAt = new THREE.Vector3();
      this._camInited = false;
      this._shadowDuelActive = false;
      this._targetCamPos = new THREE.Vector3();
      this._targetCamLook = new THREE.Vector3();
      this._soloCamPos = new THREE.Vector3();
      this._soloCamLook = new THREE.Vector3();
      this._duelCamPos = new THREE.Vector3();
      this._duelCamLook = new THREE.Vector3();

      this.renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.outputEncoding = THREE.sRGBEncoding;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.02;
      this.renderer.shadowMap.enabled = true;
      this.renderer.shadowMap.type = THREE.VSMShadowMap;
      this.renderer.setClearColor(0x030d28, 1);

      this.mountEl.innerHTML = '';
      this.mountEl.appendChild(this.renderer.domElement);

      this.renderer.domElement.addEventListener('webglcontextlost', (e) => {
        e.preventDefault();
        if (this.onLost) this.onLost(new Error('WebGL 上下文已丢失'));
      }, false);

      this.onProgress(55);

      this.scene = new THREE.Scene();
      this.scene.background = makeStudioBackdropTexture();
      this.scene.fog = new THREE.FogExp2(0x030d28, 0.022);
      this.scene.environment = buildStudioEnvironment(this.renderer);

      // Enlarged macro perspective camera (FOV 35°)
      this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
      this.camera.position.set(1.6, 3.8, 6.4);
      this.camLookAt = new THREE.Vector3(0, 1.55, 0);

      // Brushed champagne-gold material (triangle rim, plaque, card trim, table trim)
      this.goldMat = new THREE.MeshStandardMaterial({
        color: new THREE.Color(0xe6be68).convertSRGBToLinear(),
        metalness: 0.62,
        roughness: 0.28,
        emissive: new THREE.Color(0x3a2506).convertSRGBToLinear(),
        emissiveIntensity: 0.32,
        bumpMap: makeBrushedMetalBump(),
        bumpScale: 0.008,
        envMapIntensity: 1.1
      });

      // Clean sky + cool blue-velvet ground bounce (#9ab0d4) for crisp, non-muddy right-side shadows
      const hemi = new THREE.HemisphereLight(0xffffff, 0x9ab0d4, 0.34);
      this.scene.add(hemi);

      // Strong angled left key (~35.9° elevation, ~67.5° left azimuth) carving top > front > right-side depth
      const key = new THREE.DirectionalLight(0xfffdf9, 2.45);
      key.position.set(-9.2, 7.2, 3.8);
      key.castShadow = true;
      key.shadow.mapSize.set(2048, 2048);
      key.shadow.camera.near = 1.5;
      key.shadow.camera.far = 32;
      const sc = 6.2;
      key.shadow.camera.left = -sc;
      key.shadow.camera.right = sc;
      key.shadow.camera.top = sc;
      key.shadow.camera.bottom = -sc;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.025;
      key.shadow.radius = 4;
      key.shadow.blurSamples = 16;
      this.keyLight = key;
      this.scene.add(key);

      // Subtle left-shifted overhead SpotLight reinforcing chiaroscuro pool
      const spot = new THREE.SpotLight(0xfff6ec, 0.16, 34, Math.PI / 4.2, 0.82, 1.35);
      spot.position.set(-4.6, 10.8, 3.0);
      spot.target.position.set(0, 0.6, 0);
      this.scene.add(spot);
      this.scene.add(spot.target);

      // Warm back-left rim light carving the left silhouette edge
      const rim = new THREE.DirectionalLight(0xfff0dc, 0.28);
      rim.position.set(-6.8, 5.2, -5.0);
      this.scene.add(rim);

      // Subtle progressive under-cup reveal light (keeps 3-plane shading crisp when open)
      this.peekLight = new THREE.PointLight(0xfff0d2, 0, 5.2, 1.6);
      this.peekLight.position.set(0, 1.15, 0.45);
      this.scene.add(this.peekLight);

      this.buildGoldDust();
      this.buildTable();
      this.onProgress(85);
      this.buildDice();
      this.buildCup();
      this.applyLayout(this.state.layout);
      this.applyValues(this.state.diceValues);

      this.resize();
      this.update(0.016);
      this.renderer.render(this.scene, this.camera);
      this.onProgress(100);

      this.loop = (ts) => {
        if (!this.running) return;
        const dt = Math.min(0.05, (ts - this.lastTs) / 1000);
        this.lastTs = ts;
        this.time += dt;
        this.update(dt);
        this.renderer.render(this.scene, this.camera);
        this.rafId = requestAnimationFrame(this.loop);
      };
      this.rafId = requestAnimationFrame(this.loop);
    }

    buildGoldDust() {
      const THREE = window.THREE;
      const count = 30;
      const positions = new Float32Array(count * 3);
      this.dustMeta = [];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const r = Math.random() * 3.5;
        const x = Math.cos(angle) * r;
        const y = 0.55 + Math.random() * 5.6;
        const z = Math.sin(angle) * r;
        positions[i * 3] = x;
        positions[i * 3 + 1] = y;
        positions[i * 3 + 2] = z;
        this.dustMeta.push({
          bx: x, by: y, bz: z,
          phase: Math.random() * Math.PI * 2,
          speed: 0.28 + Math.random() * 0.35,
          amp: 0.14 + Math.random() * 0.22
        });
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      const mat = new THREE.PointsMaterial({
        map: makeGoldDustTexture(),
        color: new THREE.Color(0xf0c875).convertSRGBToLinear(),
        size: 0.16,
        transparent: true,
        opacity: 0.28,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      this.goldDust = new THREE.Points(geo, mat);
      this.scene.add(this.goldDust);
    }

    buildTable() {
      const THREE = window.THREE;
      const { map: velvetMap, bumpMap: velvetBump } = makeVelvetTextures();
      this.velvetBump = velvetBump;
      // Deep luxury royal-blue velvet tabletop
      const tableMat = new THREE.MeshPhysicalMaterial({
        map: velvetMap,
        bumpMap: velvetBump,
        bumpScale: 0.018,
        roughness: 0.92,
        metalness: 0.0,
        sheen: new THREE.Color(0x3f82ff).convertSRGBToLinear().multiplyScalar(0.5),
        envMapIntensity: 0.22
      });
      const tableMesh = new THREE.Mesh(new THREE.CircleGeometry(10.5, 72), tableMat);
      tableMesh.rotation.x = -Math.PI / 2;
      tableMesh.position.y = 0;
      tableMesh.receiveShadow = true;
      this.scene.add(tableMesh);

      // Shadow-safe radial vignette darkening edges smoothly to #030d28
      const vignetteMat = new THREE.MeshBasicMaterial({
        map: makeTableVignetteTexture(),
        transparent: true,
        depthWrite: false
      });
      const vignetteMesh = new THREE.Mesh(new THREE.CircleGeometry(10.5, 72), vignetteMat);
      vignetteMesh.rotation.x = -Math.PI / 2;
      vignetteMesh.position.y = 0.002;
      this.scene.add(vignetteMesh);

      // Piano-lacquer curved deep walnut wooden rim
      const walnutMat = new THREE.MeshPhysicalMaterial({
        map: makeWalnutTexture(),
        color: new THREE.Color(0x522a16).convertSRGBToLinear(),
        roughness: 0.32,
        metalness: 0.04,
        clearcoat: 0.72,
        clearcoatRoughness: 0.14,
        envMapIntensity: 0.62
      });
      const rimMesh = new THREE.Mesh(new THREE.TorusGeometry(10.72, 0.42, 24, 96), walnutMat);
      rimMesh.rotation.x = Math.PI / 2;
      rimMesh.position.y = 0.06;
      rimMesh.receiveShadow = true;
      this.scene.add(rimMesh);

      // Soft inner seam shadow ring tucking walnut & gold trim into velvet table
      const seamShadow = new THREE.Mesh(
        new THREE.RingGeometry(9.95, 10.35, 72),
        new THREE.MeshBasicMaterial({
          color: 0x020714,
          transparent: true,
          opacity: 0.38,
          depthWrite: false
        })
      );
      seamShadow.rotation.x = -Math.PI / 2;
      seamShadow.position.y = 0.005;
      this.scene.add(seamShadow);

      // Fine brushed champagne-gold inlaid trim ring
      const goldTrim = new THREE.Mesh(new THREE.TorusGeometry(10.32, 0.055, 16, 96), this.goldMat);
      goldTrim.rotation.x = Math.PI / 2;
      goldTrim.position.y = 0.08;
      this.scene.add(goldTrim);

      // Deep velvet AO contact shadow beneath cup
      const cupShadowMat = new THREE.MeshBasicMaterial({
        map: makeShadowDiscTexture(0.76),
        transparent: true,
        depthWrite: false
      });
      this.cupShadow = new THREE.Mesh(new THREE.PlaneGeometry(4.95, 4.95), cupShadowMat);
      this.cupShadow.rotation.x = -Math.PI / 2;
      this.cupShadow.position.y = 0.01;
      this.scene.add(this.cupShadow);

      this.oppCupShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(4.95, 4.95),
        cupShadowMat.clone()
      );
      this.oppCupShadow.rotation.x = -Math.PI / 2;
      this.oppCupShadow.position.set(2.05, 0.01, -2.10);
      this.oppCupShadow.visible = false;
      this.scene.add(this.oppCupShadow);

      // Compact gold-trimmed pedestal beneath opponent mini cup at upper-right corner
      this.oppPedestal = new THREE.Group();
      const pedBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.06, 1.14, 0.06, 48),
        new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(0x091d4a).convertSRGBToLinear(),
          roughness: 0.75,
          metalness: 0.08,
          clearcoat: 0.2
        })
      );
      pedBase.position.y = 0.03;
      pedBase.receiveShadow = true;
      this.oppPedestal.add(pedBase);
      const pedRim = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.026, 12, 64), this.goldMat);
      pedRim.rotation.x = Math.PI / 2;
      pedRim.position.y = 0.06;
      this.oppPedestal.add(pedRim);
      this.oppPedestal.position.set(2.8, 0.09, -3.4);
      this.oppPedestal.scale.setScalar(0.72);
      this.oppPedestal.visible = false;
      this.scene.add(this.oppPedestal);
    }

    buildDice() {
      const THREE = window.THREE;
      this.diceGroup = new THREE.Group();
      this.scene.add(this.diceGroup);

      const geom = applyDiePipDents(createRoundedBoxGeometry(DIE_SIZE, DIE_SIZE, DIE_SIZE, 0.175, 32), DIE_SIZE);
      const faceOrder = [3, 4, 1, 6, 2, 5];
      this.dieMaterials = faceOrder.map((face) => {
        const { map, normalMap } = makeDieFaceTextures(face);
        return new THREE.MeshPhysicalMaterial({
          map,
          color: new THREE.Color(0xF8F6F2).convertSRGBToLinear(),
          normalMap,
          normalScale: new THREE.Vector2(0.65, 0.65),
          roughness: 0.11,
          metalness: 0.0,
          emissive: new THREE.Color(0x000000),
          emissiveIntensity: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          ior: 1.56,
          sheen: new THREE.Color(0xffffff).multiplyScalar(0.18),
          envMapIntensity: 1.25
        });
      });

      // Dedicated deep matte-enamel pip materials with inner-wall AO vertex colors
      const { redGeo, blueGeo } = createDiePipGeometries(DIE_SIZE, 0.175);
      this.bluePipMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0x0B1A3D).convertSRGBToLinear(),
        vertexColors: true,
        metalness: 0.0,
        roughness: 0.42,
        clearcoat: 0.0,
        envMapIntensity: 0.1,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });
      this.redPipMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xC81D15).convertSRGBToLinear(),
        vertexColors: true,
        metalness: 0.0,
        roughness: 0.38,
        clearcoat: 0.0,
        envMapIntensity: 0.1,
        emissive: new THREE.Color(0x4A0402).convertSRGBToLinear(),
        emissiveIntensity: 0.06,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -1
      });

      const dieShadowTex = makeShadowDiscTexture(0.88);
      const matchGlowTex = makeGoldDustTexture();
      const makeDieNode = (parentGroup) => {
        const pivot = new THREE.Group();
        const mesh = new THREE.Mesh(geom, this.dieMaterials);
        mesh.position.y = DIE_HALF;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const bluePips = new THREE.Mesh(blueGeo, this.bluePipMat);
        bluePips.castShadow = false;
        bluePips.receiveShadow = true;
        mesh.add(bluePips);
        const redPip = new THREE.Mesh(redGeo, this.redPipMat);
        redPip.castShadow = false;
        redPip.receiveShadow = true;
        mesh.add(redPip);
        pivot.add(mesh);

        const ao = new THREE.Mesh(
          new THREE.PlaneGeometry(DIE_SIZE * 1.72, DIE_SIZE * 1.72),
          new THREE.MeshBasicMaterial({ map: dieShadowTex, transparent: true, depthWrite: false })
        );
        ao.rotation.x = -Math.PI / 2;
        ao.position.y = 0.008;
        pivot.add(ao);

        const glow = new THREE.Mesh(
          new THREE.PlaneGeometry(DIE_SIZE * 1.85, DIE_SIZE * 1.85),
          new THREE.MeshBasicMaterial({
            map: matchGlowTex,
            color: new THREE.Color(0xf4d586).convertSRGBToLinear(),
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false
          })
        );
        glow.rotation.x = -Math.PI / 2;
        glow.position.y = 0.014;
        glow.visible = false;
        pivot.add(glow);

        pivot.visible = false;
        mesh.visible = false;
        ao.visible = false;

        parentGroup.add(pivot);
        return {
          pivot, mesh, ao, glow,
          closedX: 0, closedZ: 0,
          openX: 0, openZ: 0,
          yaw: 0, face: 1, active: true,
          targetQuat: new THREE.Quaternion(),
          startQuat: new THREE.Quaternion()
        };
      };

      this.diceNodes = [];
      for (let i = 0; i < 5; i++) {
        this.diceNodes.push(makeDieNode(this.diceGroup));
      }

      // Opponent's 5 dice tucked under LEFT parallel cup (equal 1.0 scale), strictly hidden until dualReveal showdown
      this.oppDiceGroup = new THREE.Group();
      this.oppDiceGroup.position.set(-DUEL_HALF_X, 0, 0);
      this.oppDiceGroup.scale.setScalar(1.0);
      this.scene.add(this.oppDiceGroup);
      this.oppDiceNodes = [];
      for (let i = 0; i < 5; i++) {
        this.oppDiceNodes.push(makeDieNode(this.oppDiceGroup));
      }
    }

    buildCup() {
      const THREE = window.THREE;
      // Rear-rim hinge pivot architecture: cupPivot sits on tabletop (y=0), cupHinge rotates at bottom-rear rim (z = -CUP_D/2)
      const HINGE_Z = -CUP_D * 0.5;
      this.cupPivot = new THREE.Group();
      this.cupHinge = new THREE.Group();
      this.cupHinge.position.set(0, 0, HINGE_Z);
      this.cupBody = new THREE.Group();
      this.cupBody.position.set(0, 0, -HINGE_Z);
      this.cupHinge.add(this.cupBody);
      this.cupPivot.add(this.cupHinge);
      this.scene.add(this.cupPivot);

      // Crisp translucent lamb-fat bone-china white (#F8F6F2) with watery clearcoat glaze & zero emissive
      const ceramicMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xF8F6F2).convertSRGBToLinear(),
        roughness: 0.11,
        metalness: 0.0,
        emissive: new THREE.Color(0x000000),
        emissiveIntensity: 0.0,
        clearcoat: 1.0,
        clearcoatRoughness: 0.03,
        ior: 1.56,
        sheen: new THREE.Color(0xffffff).multiplyScalar(0.18),
        envMapIntensity: 1.25
      });

      // Rich high-saturation coral-orange (#d9431a)
      const coralMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xd9431a).convertSRGBToLinear(),
        roughness: 0.22,
        metalness: 0.02,
        clearcoat: 0.65,
        clearcoatRoughness: 0.12,
        envMapIntensity: 0.55
      });

      // Calibrated saturated orange for cup front triangle (suppress white studio glare)
      const frontTriMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0xC4320A).convertSRGBToLinear(),
        roughness: 0.42,
        metalness: 0.02,
        clearcoat: 0.05,
        clearcoatRoughness: 0.24,
        envMapIntensity: 0.14
      });

      // Deep midnight navy (#0b1a36)
      const navyMat = new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(0x0b1a36).convertSRGBToLinear(),
        roughness: 0.16,
        metalness: 0.08,
        clearcoat: 0.85,
        clearcoatRoughness: 0.08
      });

      const goldMat = this.goldMat;

      // Single one-piece monolithic bone-china cup (group 0: outer glazed shell, group 1: gently warm-lit inner cavity)
      const cupGeom = createSeamlessHollowCupGeometry(CUP_W, CUP_H, CUP_D);
      const cupOuterMat = ceramicMat.clone();
      cupOuterMat.vertexColors = true;
      const cupInnerMat = cupOuterMat.clone();
      cupInnerMat.emissive = new THREE.Color(0xfff0dc).convertSRGBToLinear();
      cupInnerMat.emissiveIntensity = 0.0;
      cupInnerMat.clearcoat = 1.0;
      cupInnerMat.clearcoatRoughness = 0.04;
      cupInnerMat.envMapIntensity = 1.1;
      const cupMesh = new THREE.Mesh(cupGeom, [cupOuterMat, cupInnerMat]);
      cupMesh.castShadow = true;
      cupMesh.receiveShadow = true;
      this.cupBody.add(cupMesh);

      // Soft recessed drop shadow behind the front coral triangle
      const triShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.55, 1.55),
        new THREE.MeshBasicMaterial({
          map: makeShadowDiscTexture(0.42),
          transparent: true,
          depthWrite: false
        })
      );
      triShadow.position.set(-0.02, CUP_H * 0.53, CUP_D / 2 + 0.003);
      this.cupBody.add(triShadow);

      // Front face (+Z): coral-orange 3D triangle with champagne-gold rim + engraved「来一局」gold plaque
      const goldPts = [[-0.58, -0.72], [0.76, 0], [-0.58, 0.72]];
      const goldShape = makeRoundedTriangleShape(goldPts, 0.16);
      const goldTriGeo = new THREE.ExtrudeGeometry(goldShape, {
        depth: 0.08,
        bevelEnabled: true,
        bevelThickness: 0.032,
        bevelSize: 0.025,
        bevelSegments: 5
      });
      const goldTri = new THREE.Mesh(goldTriGeo, goldMat);
      goldTri.position.set(-0.08, CUP_H * 0.56, CUP_D / 2 - 0.045);
      goldTri.castShadow = true;
      goldTri.receiveShadow = true;
      this.cupBody.add(goldTri);

      const coralPts = [[-0.54, -0.67], [0.71, 0], [-0.54, 0.67]];
      const coralShape = makeRoundedTriangleShape(coralPts, 0.15);
      const coralTriGeo = new THREE.ExtrudeGeometry(coralShape, {
        depth: 0.11,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.032,
        bevelSegments: 5
      });
      const coralTri = new THREE.Mesh(coralTriGeo, frontTriMat);
      coralTri.position.set(-0.08, CUP_H * 0.56, CUP_D / 2 - 0.015);
      coralTri.castShadow = true;
      coralTri.receiveShadow = true;
      this.cupBody.add(coralTri);

      // Soft contact shadow directly behind the front plaque
      const plaqueShadow = new THREE.Mesh(
        new THREE.PlaneGeometry(1.68, 0.68),
        new THREE.MeshBasicMaterial({
          map: makeShadowDiscTexture(0.45),
          transparent: true,
          depthWrite: false
        })
      );
      plaqueShadow.position.set(0, CUP_H * 0.215, CUP_D / 2 + 0.004);
      this.cupBody.add(plaqueShadow);

      // Front champagne-gold metallic plaque engraved with「来一局」
      const plaqueTex = makePlaqueTexture();
      const plaqueFrontMat = new THREE.MeshStandardMaterial({
        map: plaqueTex,
        metalness: 0.62,
        roughness: 0.28,
        emissive: new THREE.Color(0x3a2506).convertSRGBToLinear(),
        emissiveIntensity: 0.28,
        envMapIntensity: 1.05
      });
      const plaqueMats = [goldMat, goldMat, goldMat, goldMat, plaqueFrontMat, goldMat];
      const plaqueMesh = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 0.07), plaqueMats);
      plaqueMesh.position.set(0, CUP_H * 0.225, CUP_D / 2 - 0.01);
      plaqueMesh.castShadow = true;
      plaqueMesh.receiveShadow = true;
      this.cupBody.add(plaqueMesh);

      // Right face (+X): 3 clean deep-navy concave dots arranged along a balanced 45° diagonal on the 1:1 square side
      const dotAoMat = new THREE.MeshBasicMaterial({
        map: makeShadowDiscTexture(0.55),
        transparent: true,
        depthWrite: false
      });
      const dotAoGeo = new THREE.PlaneGeometry(0.62, 0.62);
      const dotSpecs = [
        [0.63, CUP_H * 0.70],
        [0.0, CUP_H * 0.50],
        [-0.63, CUP_H * 0.30]
      ];
      dotSpecs.forEach(([dz, dy]) => {
        const dotAo = new THREE.Mesh(dotAoGeo, dotAoMat);
        dotAo.rotation.y = Math.PI / 2;
        dotAo.position.set(CUP_W / 2 + 0.004, dy + 0.025, dz + 0.025);
        this.cupBody.add(dotAo);

        const dot = new THREE.Mesh(new THREE.SphereGeometry(0.24, 28, 22), navyMat);
        dot.scale.set(0.26, 1, 1);
        dot.position.set(CUP_W / 2 - 0.014, dy, dz);
        dot.castShadow = true;
        dot.receiveShadow = true;
        this.cupBody.add(dot);
      });

      // Top face (+Y): 3 LatheGeometry glossy pawns (center coral-orange, sides midnight navy) seated inside flat top roof
      const pawnProfile = [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.36, 0.0),
        new THREE.Vector2(0.35, 0.08),
        new THREE.Vector2(0.28, 0.28),
        new THREE.Vector2(0.20, 0.62),
        new THREE.Vector2(0.25, 0.70),
        new THREE.Vector2(0.18, 0.76),
        new THREE.Vector2(0.29, 0.96),
        new THREE.Vector2(0.27, 1.12),
        new THREE.Vector2(0.16, 1.24),
        new THREE.Vector2(0.0, 1.28)
      ];
      const pawnGeo = new THREE.LatheGeometry(pawnProfile, 36);
      const wellGeo = new THREE.RingGeometry(0.33, 0.42, 32);
      const wellMat = new THREE.MeshStandardMaterial({ color: 0xe4e7ef, roughness: 0.4, side: THREE.DoubleSide });
      const pawnWellAoMat = new THREE.MeshBasicMaterial({
        map: makeShadowDiscTexture(0.82),
        transparent: true,
        depthWrite: false
      });

      const pawnSpecs = [
        { x: -0.65, z: -0.04, mat: navyMat, s: 0.96 },
        { x: 0.0, z: 0.32, mat: coralMat, s: 1.08 },
        { x: 0.65, z: -0.04, mat: navyMat, s: 0.96 }
      ];
      pawnSpecs.forEach((p) => {
        const well = new THREE.Mesh(wellGeo, wellMat);
        well.scale.setScalar(p.s);
        well.rotation.x = -Math.PI / 2;
        well.position.set(p.x, CUP_H - 0.032, p.z);
        this.cupBody.add(well);

        const wellAo = new THREE.Mesh(new THREE.PlaneGeometry(0.92 * p.s, 0.92 * p.s), pawnWellAoMat);
        wellAo.rotation.x = -Math.PI / 2;
        wellAo.position.set(p.x, CUP_H - 0.036, p.z);
        this.cupBody.add(wellAo);

        // Brushed champagne-gold collar bezel around each top pawn socket
        const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.37 * p.s, 0.022, 12, 36), goldMat);
        bezel.rotation.x = Math.PI / 2;
        bezel.position.set(p.x, CUP_H - 0.030, p.z);
        bezel.castShadow = true;
        bezel.receiveShadow = true;
        this.cupBody.add(bezel);

        const pawn = new THREE.Mesh(pawnGeo, p.mat);
        pawn.scale.setScalar(p.s);
        pawn.position.set(p.x, CUP_H - 0.075, p.z);
        pawn.castShadow = true;
        pawn.receiveShadow = true;
        this.cupBody.add(pawn);
      });

      // Back ceramic playing cards fanned diagonally (left Spade, right Heart)
      const cw = 1.48;
      const ch = 2.18;
      const cr = 0.22;
      const cardShape = new THREE.Shape();
      cardShape.moveTo(-cw / 2 + cr, -ch / 2);
      cardShape.lineTo(cw / 2 - cr, -ch / 2);
      cardShape.quadraticCurveTo(cw / 2, -ch / 2, cw / 2, -ch / 2 + cr);
      cardShape.lineTo(cw / 2, ch / 2 - cr);
      cardShape.quadraticCurveTo(cw / 2, ch / 2, cw / 2 - cr, ch / 2);
      cardShape.lineTo(-cw / 2 + cr, ch / 2);
      cardShape.quadraticCurveTo(-cw / 2, ch / 2, -cw / 2, ch / 2 - cr);
      cardShape.lineTo(-cw / 2, -ch / 2 + cr);
      cardShape.quadraticCurveTo(-cw / 2, -ch / 2, -cw / 2 + cr, -ch / 2);

      const makeCard = (isHeart, x, rotZ, rotY) => {
        const group = new THREE.Group();
        const bodyGeo = new THREE.ExtrudeGeometry(cardShape, {
          depth: 0.085,
          bevelEnabled: true,
          bevelThickness: 0.022,
          bevelSize: 0.022,
          bevelSegments: 3
        });
        const body = new THREE.Mesh(bodyGeo, ceramicMat);
        body.castShadow = true;
        body.receiveShadow = true;
        group.add(body);

        const rimGeo = new THREE.ExtrudeGeometry(cardShape, {
          depth: 0.02,
          bevelEnabled: true,
          bevelThickness: 0.012,
          bevelSize: 0.014,
          bevelSegments: 2
        });
        const rimMesh = new THREE.Mesh(rimGeo, goldMat);
        rimMesh.scale.set(1.015, 1.01, 1);
        rimMesh.position.z = 0.04;
        rimMesh.castShadow = true;
        rimMesh.receiveShadow = true;
        group.add(rimMesh);

        const faceTex = makeCardTexture(isHeart);
        const faceMat = new THREE.MeshPhysicalMaterial({
          map: faceTex,
          roughness: 0.12,
          metalness: 0.0,
          clearcoat: 1.0,
          clearcoatRoughness: 0.03,
          ior: 1.56,
          envMapIntensity: 1.15
        });
        const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(cw * 0.92, ch * 0.93), faceMat);
        frontFace.position.z = 0.11;
        frontFace.castShadow = true;
        frontFace.receiveShadow = true;
        group.add(frontFace);

        const backFace = new THREE.Mesh(new THREE.PlaneGeometry(cw * 0.92, ch * 0.93), ceramicMat);
        backFace.rotation.y = Math.PI;
        backFace.position.z = -0.025;
        backFace.castShadow = true;
        backFace.receiveShadow = true;
        group.add(backFace);

        group.position.set(x, CUP_H + 0.34, -0.76);
        group.rotation.set(-0.08, rotY, rotZ);
        return group;
      };

      this.cupBody.add(makeCard(false, -0.86, 0.29, 0.18));
      this.cupBody.add(makeCard(true, 0.86, -0.29, -0.18));

      // Opponent porcelain cup (cloned with rear-rim hinge hierarchy + subtle navy triangle & champagne-gold center pawn)
      this.oppCupPivot = this.cupPivot.clone(true);
      this.oppCupHinge = this.oppCupPivot.children[0];
      this.oppCupBody = this.oppCupHinge ? this.oppCupHinge.children[0] : null;
      this.oppCupPivot.traverse((child) => {
        if (!child.isMesh) return;
        if (child.material === coralMat || child.material === frontTriMat) {
          // Distinguish opponent cup: center pawn -> champagne gold, front triangle -> midnight navy
          child.material = (child.geometry === pawnGeo) ? goldMat : navyMat;
        }
      });
      this.oppCupPivot.position.set(-DUEL_HALF_X, 0, 0);
      this.oppCupPivot.scale.setScalar(1.0);
      this.oppCupPivot.rotation.set(0, 0.10, 0);
      this.oppCupPivot.visible = false;
      this.scene.add(this.oppCupPivot);
    }

    applyOpponentDice(values, layout) {
      const THREE = window.THREE;
      const vals = Array.isArray(values) ? values.slice(0, 5) : [];
      const nodes = layout || computeDiceLayout(Math.max(1, vals.length || 5));
      const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
      for (let i = 0; i < this.oppDiceNodes.length; i++) {
        const d = this.oppDiceNodes[i];
        const v = vals[i];
        const slot = nodes[i] || { closedX: 0, closedZ: 0, openX: 0, openZ: 0, yaw: 0 };
        d.closedX = slot.closedX !== undefined ? slot.closedX : 0;
        d.closedZ = slot.closedZ !== undefined ? slot.closedZ : 0;
        d.openX = slot.openX !== undefined ? slot.openX : slot.x || 0;
        d.openZ = slot.openZ !== undefined ? slot.openZ : slot.z || 0;
        d.yaw = slot.yaw || 0;
        d.pivot.rotation.y = d.yaw;
        if (!v) {
          d.active = false;
          d.pivot.visible = false;
          continue;
        }
        d.active = true;
        d.face = v;
        const rot = FACE_ROTATIONS[v] || [0, 0];
        tmpEuler.set(rot[0], 0, rot[1], 'XYZ');
        d.targetQuat.setFromEuler(tmpEuler);
        d.mesh.quaternion.copy(d.targetQuat);
      }
    }

    triggerPoke(target) {
      if (target === 'self') this.selfPokeAmp = 1;
      else this.oppPokeAmp = 1;
    }

    hitTestOpponentCup(clientX, clientY) {
      if (!this.oppCupPivot || !this.oppCupPivot.visible || !this.renderer) return false;
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      this._ndcVec.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      this._raycaster.setFromCamera(this._ndcVec, this.camera);
      const hits = this._raycaster.intersectObject(this.oppCupPivot, true);
      return hits.length > 0;
    }

    hitTestSelfCup(clientX, clientY) {
      if (!this.cupPivot || !this.cupPivot.visible || !this.renderer) return false;
      const rect = this.renderer.domElement.getBoundingClientRect();
      if (!rect.width || !rect.height) return false;
      this._ndcVec.set(
        ((clientX - rect.left) / rect.width) * 2 - 1,
        -((clientY - rect.top) / rect.height) * 2 + 1
      );
      this._raycaster.setFromCamera(this._ndcVec, this.camera);
      const hits = this._raycaster.intersectObject(this.cupPivot, true);
      return hits.length > 0;
    }

    applyLayout(layout) {
      const nodes = layout || [];
      for (let i = 0; i < this.diceNodes.length; i++) {
        const slot = nodes[i] || { closedX: 0, closedZ: 0, openX: 0, openZ: 0, yaw: 0 };
        const d = this.diceNodes[i];
        d.closedX = slot.closedX !== undefined ? slot.closedX : 0;
        d.closedZ = slot.closedZ !== undefined ? slot.closedZ : 0;
        d.openX = slot.openX !== undefined ? slot.openX : slot.x || 0;
        d.openZ = slot.openZ !== undefined ? slot.openZ : slot.z || 0;
        d.yaw = slot.yaw || 0;
        d.pivot.position.set(d.closedX, 0, d.closedZ);
        d.pivot.rotation.y = d.yaw;
      }
    }

    applyValues(values) {
      const THREE = window.THREE;
      const vals = Array.isArray(values) && values.length > 0 ? values : cryptoRollHand(5);
      const tmpEuler = new THREE.Euler(0, 0, 0, 'XYZ');
      for (let i = 0; i < this.diceNodes.length; i++) {
        const d = this.diceNodes[i];
        const v = vals[i];
        if (!v) {
          d.active = false;
          d.pivot.visible = false;
          d.mesh.visible = false;
          d.ao.visible = false;
          continue;
        }
        d.active = true;
        d.face = v;
        const rot = FACE_ROTATIONS[v] || [0, 0];
        tmpEuler.set(rot[0], 0, rot[1], 'XYZ');
        d.targetQuat.setFromEuler(tmpEuler);
        d.mesh.quaternion.copy(d.targetQuat);
      }
    }

    triggerScatter() {
      const THREE = window.THREE;
      const tumbleEuler = new THREE.Euler(0, 0, 0, 'XYZ');
      const tumbleQuat = new THREE.Quaternion();
      for (let i = 0; i < this.diceNodes.length; i++) {
        const d = this.diceNodes[i];
        tumbleEuler.set(
          (cryptoRandomFloat() - 0.5) * Math.PI * 2.2,
          (cryptoRandomFloat() - 0.5) * Math.PI * 1.6,
          (cryptoRandomFloat() - 0.5) * Math.PI * 2.2,
          'XYZ'
        );
        tumbleQuat.setFromEuler(tumbleEuler);
        d.startQuat.copy(d.targetQuat).multiply(tumbleQuat);
      }
      this.scatterAnim = 1;
    }

    sync3DSize() {
      this.resize();
    }

    resize() {
      const w = Math.max(1, Math.round(this.mountEl.clientWidth || this.mountEl.getBoundingClientRect().width || window.innerWidth));
      const h = Math.max(1, Math.round(this.mountEl.clientHeight || this.mountEl.getBoundingClientRect().height || window.innerHeight));
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
      this.viewW = w;
      this.viewH = h;
      this._oppAnchorDirty = true;
    }

    recomputeOpponentAnchor() {
      this._oppAnchorPos.set(-DUEL_HALF_X, 0, 0);
      this._oppAnchorDirty = false;
    }

    update(dt) {
      const isDuel = !!this.state.duelMode;
      const isDualRev = isDuel && !!this.state.dualReveal;
      const isFormalOpen = !!this.state.isRevealed || isDualRev;

      // Unified rear-rim hinge open progress strictly clamped to [0, 1] with crisp top lock at 100%
      const targetOpen = clamp(isFormalOpen ? 1 : (this.state.peekProgress || 0), 0, 1);
      let openSpeed = 9.5;
      if (this.state.isDragging && !isFormalOpen) {
        openSpeed = 16.5; // weighted porcelain follow under finger
      } else if (this.state.shaking) {
        openSpeed = 13.5; // crisp close when starting shake
      } else if (isFormalOpen) {
        openSpeed = 7.2; // silky tilted-open + clean brake at top
      }
      this.smoothOpen = clamp(lerp(this.smoothOpen, targetOpen, 1 - Math.exp(-openSpeed * dt)), 0, 1);
      if (targetOpen === 0 && this.smoothOpen < 0.001) this.smoothOpen = 0;
      if (targetOpen === 1 && this.smoothOpen > 0.997) this.smoothOpen = 1;

      if (this.smoothOpen > 0.14) this._wasLifted = true;
      if (!this.state.isDragging && !isFormalOpen && this._wasLifted && this.smoothOpen < 0.045) {
        this._wasLifted = false;
        this.closeBounce = 1.0;
      }
      if (isFormalOpen || targetOpen >= 1) {
        this._wasLifted = false;
        this.closeBounce = 0;
      }

      // Attenuate lateral wobble to 0 as cup reaches 100% ceiling so top open pose locks rock-steady
      const topBrake = clamp(1 - (this.smoothOpen - 0.78) / 0.22, 0, 1);
      const tiltTarget = (this.state.isDragging && !isFormalOpen) ? (this.state.peekTilt || 0) * topBrake : 0;
      this.smoothTilt = lerp(this.smoothTilt, tiltTarget, 1 - Math.exp(-15 * dt));
      this.closeBounce = Math.max(0, this.closeBounce - dt * 6.5);
      const bounceAngle = this.closeBounce > 0
        ? Math.sin(this.closeBounce * Math.PI) * 0.042 * this.closeBounce
        : 0;

      if (isDualRev) {
        this.oppRevealAnim = Math.min(1, this.oppRevealAnim + dt / 0.45);
      } else {
        this.oppRevealAnim = Math.max(0, this.oppRevealAnim - dt / 0.32);
      }

      const openT = clamp(this.smoothOpen, 0, 1);
      const camOpen = openT * openT * (3 - 2 * openT);

      this.smoothPeek = openT;
      this.revealAnim = isFormalOpen ? openT : 0;
      this.smoothReveal = camOpen;
      this.smoothDuel = lerp(this.smoothDuel, isDuel ? 1 : 0, 1 - Math.exp(-5.0 * dt));
      this.smoothDualReveal = lerp(this.smoothDualReveal, isDualRev ? 1 : 0, 1 - Math.exp(-4.8 * dt));
      this.smoothOppPeek = lerp(this.smoothOppPeek, isDualRev ? 0 : (this.state.oppPeek || 0), 1 - Math.exp(-8.5 * dt));

      const targetShake = this.state.shaking ? 1 : 0;
      this.shakeAmp = lerp(this.shakeAmp, targetShake, 1 - Math.exp(-16 * dt));
      if (!this.state.shaking && this.shakeAmp < 0.002) this.shakeAmp = 0;

      const targetOppShake = (isDuel && this.state.oppShaking) ? 1 : 0;
      this.oppShakeAmp = lerp(this.oppShakeAmp, targetOppShake, 1 - Math.exp(-16 * dt));
      if (!targetOppShake && this.oppShakeAmp < 0.002) this.oppShakeAmp = 0;

      this.selfPokeAmp = Math.max(0, this.selfPokeAmp - dt * 2.8);
      this.oppPokeAmp = Math.max(0, this.oppPokeAmp - dt * 2.8);
      this.scatterAnim = Math.max(0, this.scatterAnim - dt * 2.4);

      if (this.goldDust && this.dustMeta) {
        const pos = this.goldDust.geometry.attributes.position.array;
        for (let i = 0; i < this.dustMeta.length; i++) {
          const m = this.dustMeta[i];
          pos[i * 3] = m.bx + Math.sin(this.time * m.speed + m.phase) * m.amp;
          pos[i * 3 + 1] = m.by + Math.cos(this.time * m.speed * 0.72 + m.phase) * m.amp * 0.85;
          pos[i * 3 + 2] = m.bz + Math.cos(this.time * m.speed * 0.6 + m.phase) * m.amp * 0.7;
        }
        this.goldDust.geometry.attributes.position.needsUpdate = true;
      }

      // Expand shadow frustum cleanly in 2P parallel dual-cup mode so both cups cast full angled VSM shadows
      if (this.keyLight && this._shadowDuelActive !== isDuel) {
        this._shadowDuelActive = isDuel;
        const sc = isDuel ? 8.8 : 6.2;
        this.keyLight.shadow.camera.left = -sc;
        this.keyLight.shadow.camera.right = sc;
        this.keyLight.shadow.camera.top = sc;
        this.keyLight.shadow.camera.bottom = -sc;
        this.keyLight.shadow.camera.updateProjectionMatrix();
      }

      // Compute camera parameters (100% locked solo formula vs 4-state cinematic 2P camera machine)
      const aspect = this.camera.aspect || 0.56;
      const vFov = (this.camera.fov * Math.PI) / 180;
      const hFovHalf = Math.atan(Math.tan(vFov / 2) * aspect);
      const cupProjectedHalf = 2.40;
      const distByWidth = cupProjectedHalf / (Math.tan(hFovHalf) * 0.65);
      const distByHeight = 4.65 / Math.tan(vFov / 2);
      const idleDist = clamp(Math.max(distByWidth, distByHeight * 0.66), 8.8, 19.8);
      const shortScreenFactor = aspect > 0.56 ? (1.10 + clamp((aspect - 0.56) * 0.32, 0, 0.04)) : 1.0;
      const adjustedIdleDist = clamp(idleDist * shortScreenFactor, 8.8, 22.0);

      // 100% preserved Solo camera
      const soloDist = adjustedIdleDist * (1 - 0.34 * camOpen);
      const idleActive = !this.state.isDragging && !this.state.shaking;
      const idleBreathYaw = idleActive ? Math.sin(this.time * 0.65) * 0.012 * (1 - camOpen) : 0;
      const idleBreathPitch = idleActive ? Math.cos(this.time * 0.52) * 0.008 * (1 - camOpen) : 0;
      const soloYaw = lerp(0.32, 0.08, camOpen) + idleBreathYaw;
      const soloPitch = lerp(0.49, 0.84, camOpen) + idleBreathPitch;
      const soloLookY = lerp(1.56, 0.60, camOpen);
      const soloLookZ = lerp(0.0, -0.18, camOpen);

      this._soloCamLook.set(0, soloLookY, soloLookZ);
      this._soloCamPos.set(
        Math.sin(soloYaw) * Math.cos(soloPitch) * soloDist,
        soloLookY + Math.sin(soloPitch) * soloDist,
        soloLookZ + Math.cos(soloYaw) * Math.cos(soloPitch) * soloDist
      );

      // 2P 4-State Cinematic Camera State Machine
      const inDuelBlend = isDuel || this.smoothDuel >= 0.005;
      if (!isDuel) {
        this.camState = 'solo';
      } else if (isDualRev) {
        this.camState = 'showdown'; // State 4: centered 53.5° parallel showdown
      } else if (targetOpen > 0.005 || (this.state.isDragging && openT > 0.005)) {
        this.camState = 'peeking'; // State 2: lean-in side peek onto right (self) cup
      } else if (openT > 0.005) {
        this.camState = 'closing'; // State 3: smooth ~0.35s return to 46° overview
      } else {
        this.camState = 'idle_duel'; // State 1: parallel 46° dual-cup standoff
      }

      if (inDuelBlend) {
        const duelHalfW = 4.24;
        const duelIdleDist = clamp(Math.max((duelHalfW / 0.87) / Math.tan(hFovHalf), 5.4 / Math.tan(vFov / 2)), 14.0, 36.5);
        const peekCloseDist = clamp(Math.max(2.12 / Math.tan(hFovHalf), 4.1 / Math.tan(vFov / 2)), 8.2, 15.6);

        let dLookX, dLookY, dLookZ, dYaw, dPitch, dDist;
        if (this.camState === 'showdown' || isDualRev) {
          // State 4: dual-cup simultaneous open overview (53.5° elevation)
          dLookX = 0;
          dLookY = 0.36;
          dLookZ = -0.20;
          dYaw = 0.0;
          dPitch = 0.934;
          dDist = duelIdleDist * 1.07;
        } else {
          // States 1, 2, 3: smoothly tied to camOpen (0 = 46° dual standoff, 1 = 28° right-side peek macro)
          const p = camOpen;
          dLookX = lerp(0, DUEL_HALF_X, p);
          dLookY = lerp(1.38, 0.42, p);
          dLookZ = lerp(0, 0.14, p);
          dYaw = lerp(0.075 + idleBreathYaw, 0.25, p);
          dPitch = lerp(0.803 + idleBreathPitch, 0.489, p);
          dDist = lerp(duelIdleDist, peekCloseDist, p);
        }

        this._duelCamLook.set(dLookX, dLookY, dLookZ);
        this._duelCamPos.set(
          dLookX + Math.sin(dYaw) * Math.cos(dPitch) * dDist,
          dLookY + Math.sin(dPitch) * dDist,
          dLookZ + Math.cos(dYaw) * Math.cos(dPitch) * dDist
        );

        this._targetCamLook.copy(this._soloCamLook).lerp(this._duelCamLook, this.smoothDuel);
        this._targetCamPos.copy(this._soloCamPos).lerp(this._duelCamPos, this.smoothDuel);

        if (!this._camInited) {
          this.curCamPos.copy(this._targetCamPos);
          this.curCamLookAt.copy(this._targetCamLook);
          this._camInited = true;
        } else {
          const camDamp = (this.camState === 'peeking' && this.state.isDragging)
            ? 14.0
            : (this.camState === 'showdown' ? 6.5 : 9.0);
          const alpha = 1 - Math.exp(-camDamp * dt);
          this.curCamPos.lerp(this._targetCamPos, alpha);
          this.curCamLookAt.lerp(this._targetCamLook, alpha);
        }

        this.camLookAt.copy(this.curCamLookAt);
        this.camera.position.copy(this.curCamPos);
        this.camera.lookAt(this.camLookAt);
      } else {
        this.camLookAt.copy(this._soloCamLook);
        this.camera.position.copy(this._soloCamPos);
        this.camera.lookAt(this.camLookAt);
        this.curCamPos.copy(this._soloCamPos);
        this.curCamLookAt.copy(this._soloCamLook);
        this._camInited = true;
      }

      // Compensate exponential fog density in wide 2P views so white porcelain stays pure #F8F6F2
      if (this.scene && this.scene.fog) {
        const curDist = this.camera.position.distanceTo(this.camLookAt);
        this.scene.fog.density = inDuelBlend
          ? 0.022 * Math.min(1, 13.5 / Math.max(13.5, curDist))
          : 0.022;
      }

      // Self cup: centered in solo, RIGHT side (+DUEL_HALF_X) in 2P parallel mode
      const selfBaseX = lerp(0, DUEL_HALF_X, this.smoothDuel);
      const selfBaseZ = 0;
      this.cupPivot.scale.setScalar(1.0);
      this.diceGroup.position.set(selfBaseX, 0, 0);
      this.diceGroup.scale.setScalar(1.0);

      const MAX_TILT_RAD = 1.0472; // 60.0° hard ceiling (within 58°~62°), never flips past top
      const tiltAngle = clamp(openT, 0, 1) * MAX_TILT_RAD + (isFormalOpen || openT >= 0.98 ? 0 : bounceAngle);
      const hingeRotX = -tiltAngle;
      const hingeRotZ = -this.smoothTilt * 0.18 * Math.min(1, openT * 2.2) - camOpen * 0.035;

      // Rear rim stays planted on tabletop (y=0), sliding smoothly back 0.58m so zero dice/table clipping
      this.cupHinge.position.y = Math.abs(Math.sin(hingeRotZ)) * (CUP_W * 0.46);
      this.cupHinge.position.z = -CUP_D * 0.5 - camOpen * 0.58;
      this.cupHinge.rotation.set(hingeRotX, 0, hingeRotZ);

      const sx = this.shakeAmp > 0 ? Math.sin(this.time * 48) * this.shakeAmp * 0.36 : 0;
      const sy = this.shakeAmp > 0 ? Math.abs(Math.cos(this.time * 40)) * this.shakeAmp * 0.20 : 0;
      const sz = this.shakeAmp > 0 ? Math.cos(this.time * 43) * this.shakeAmp * 0.16 : 0;
      const srz = (this.shakeAmp > 0 ? Math.sin(this.time * 36) * this.shakeAmp * 0.16 : 0) +
        (this.selfPokeAmp > 0 ? Math.sin(this.time * 44) * this.selfPokeAmp * 0.14 : 0);
      const srx = (this.shakeAmp > 0 ? Math.cos(this.time * 31) * this.shakeAmp * 0.10 : 0) +
        (this.selfPokeAmp > 0 ? Math.cos(this.time * 38) * this.selfPokeAmp * 0.08 : 0);

      this.cupPivot.position.set(selfBaseX + sx, sy, selfBaseZ + sz);
      const selfIdleYaw = lerp(-0.14, -0.10, this.smoothDuel);
      this.cupPivot.rotation.set(srx, selfIdleYaw * (1 - camOpen * 0.45), srz);

      const openFactor = openT;
      if (this.peekLight) {
        this.peekLight.position.set(selfBaseX, 1.15, 0.45);
        this.peekLight.intensity = openFactor * 0.12;
      }
      if (this.dieMaterials) {
        const dieEnv = lerp(1.1, 1.25, Math.min(1, openFactor * 1.35));
        for (let i = 0; i < this.dieMaterials.length; i++) {
          this.dieMaterials[i].envMapIntensity = dieEnv;
        }
      }

      const shScale = 1 + camOpen * 0.24;
      this.cupShadow.scale.set(shScale, shScale, 1);
      this.cupShadow.position.set(selfBaseX + sx * 0.7, 0.01, selfBaseZ + sz * 0.7 - camOpen * 1.25);
      this.cupShadow.material.opacity = clamp(1 - camOpen * 0.46, 0.22, 1);

      // Opponent cup: LEFT parallel full-size (1.0x) porcelain cup at (-DUEL_HALF_X, 0, 0)
      const showOpp = this.smoothDuel > 0.02;
      this.oppCupPivot.visible = showOpp;
      this.oppCupShadow.visible = showOpp;
      if (this.oppPedestal) this.oppPedestal.visible = false;
      const oppBaseX = -DUEL_HALF_X;
      const oppBaseY = 0;
      const oppBaseZ = 0;
      const oppScale = 1.0;
      let oppLiftY = 0;
      const op = this.oppRevealAnim;
      const oppOpen = op * op * (3 - 2 * op);

      if (showOpp) {
        this.oppDiceGroup.position.set(oppBaseX, oppBaseY, oppBaseZ);
        this.oppDiceGroup.scale.setScalar(oppScale);
        this.oppCupPivot.scale.setScalar(oppScale);

        // Opponent peek tilts subtly away from viewer (never exposes dice!); formal showdown opens parallel on rear hinge
        oppLiftY = this.smoothOppPeek * 0.05 * (1 - oppOpen);
        const oppPeekTiltX = this.smoothOppPeek * 0.16 * (1 - oppOpen);
        const oppPeekWobble = Math.sin(this.time * 5.5) * 0.025 * this.smoothOppPeek * (1 - oppOpen);

        const osx = this.oppShakeAmp > 0 ? Math.sin(this.time * 46 + 1.3) * this.oppShakeAmp * 0.32 : 0;
        const osy = this.oppShakeAmp > 0 ? Math.abs(Math.cos(this.time * 39 + 0.7)) * this.oppShakeAmp * 0.18 : 0;
        const osz = this.oppShakeAmp > 0 ? Math.cos(this.time * 41 + 0.4) * this.oppShakeAmp * 0.14 : 0;
        const osrz = (this.oppShakeAmp > 0 ? Math.sin(this.time * 35) * this.oppShakeAmp * 0.15 : 0) +
          (this.oppPokeAmp > 0 ? Math.sin(this.time * 44) * this.oppPokeAmp * 0.14 : 0);
        const osrx = (this.oppShakeAmp > 0 ? Math.cos(this.time * 30) * this.oppShakeAmp * 0.09 : 0) +
          (this.oppPokeAmp > 0 ? Math.cos(this.time * 38) * this.oppPokeAmp * 0.08 : 0);

        this.oppCupPivot.position.set(oppBaseX + osx, oppBaseY + oppLiftY + osy, oppBaseZ + osz);
        this.oppCupPivot.rotation.set(oppPeekTiltX + osrx, 0.10 * (1 - oppOpen * 0.45), osrz + oppPeekWobble);

        if (this.oppCupHinge) {
          const ohRotX = -oppOpen * 1.0472;
          const ohRotZ = oppOpen * 0.035;
          this.oppCupHinge.position.y = Math.abs(Math.sin(ohRotZ)) * (CUP_W * 0.46);
          this.oppCupHinge.position.z = -CUP_D * 0.5 - oppOpen * 0.58;
          this.oppCupHinge.rotation.set(ohRotX, 0, ohRotZ);
        }

        const oShScale = oppScale * (1 + oppOpen * 0.24);
        this.oppCupShadow.scale.set(oShScale, oShScale, 1);
        this.oppCupShadow.position.set(oppBaseX + osx * 0.7, 0.01, oppBaseZ + osz * 0.7 - oppOpen * 1.25);
        this.oppCupShadow.material.opacity = clamp(1 - this.smoothOppPeek * 0.20 - oppOpen * 0.46, 0.22, 1);
      }

      // Self 5 dice: ironclad zero-clipping + progressive reveal light + warm gold match glow on dualReveal
      const showDice = (openFactor > 0.015 && !this.state.shaking) || isDualRev;
      const expandT = clamp((openFactor - 0.015) / 0.48, 0, 1);
      const expandSmooth = expandT * expandT * (3 - 2 * expandT);
      const calledFace = this.state.dualCalledFace || 0;

      for (let i = 0; i < this.diceNodes.length; i++) {
        const d = this.diceNodes[i];
        if (!d.active || !showDice) {
          d.pivot.visible = false;
          d.mesh.visible = false;
          d.ao.visible = false;
          d.glow.visible = false;
          continue;
        }
        d.pivot.visible = true;
        d.mesh.visible = true;
        d.ao.visible = true;

        const curX = lerp(d.closedX, d.openX, expandSmooth);
        const curZ = lerp(d.closedZ, d.openZ, expandSmooth);
        const hop = Math.sin(this.scatterAnim * Math.PI) * 0.22 * (0.72 + (i % 3) * 0.14);
        d.pivot.position.set(curX, hop, curZ);
        if (this.scatterAnim > 0.001) {
          const settleT = 1 - this.scatterAnim;
          const easeOut = 1 - Math.pow(1 - settleT, 3);
          d.mesh.quaternion.copy(d.startQuat).slerp(d.targetQuat, easeOut);
        } else {
          d.mesh.quaternion.copy(d.targetQuat);
        }
        d.ao.scale.setScalar(1 + hop * 0.4);
        d.ao.material.opacity = clamp((1 - hop * 1.3) * Math.min(1, openFactor * 1.6), 0.18, 1);
        const isMatch = isDualRev && calledFace > 0 && (d.face === calledFace || (calledFace !== 1 && d.face === 1));
        d.glow.visible = isMatch;
        if (isMatch) {
          d.glow.material.opacity = 0.65 + Math.sin(this.time * 5.2 + i) * 0.18;
        }
      }

      // Opponent 5 dice: STRICTLY hidden unless server-authorized dualReveal === true
      const showOppDice = isDualRev && this.oppRevealAnim > 0.05;
      const oppExp = clamp(this.oppRevealAnim * 1.35, 0, 1);
      const oppExpSmooth = oppExp * oppExp * (3 - 2 * oppExp);
      for (let i = 0; i < this.oppDiceNodes.length; i++) {
        const d = this.oppDiceNodes[i];
        if (!d.active || !showOppDice) {
          d.pivot.visible = false;
          d.mesh.visible = false;
          d.ao.visible = false;
          d.glow.visible = false;
          continue;
        }
        d.pivot.visible = true;
        d.mesh.visible = true;
        d.ao.visible = true;
        d.pivot.position.set(lerp(d.closedX, d.openX, oppExpSmooth), 0, lerp(d.closedZ, d.openZ, oppExpSmooth));
        d.mesh.quaternion.copy(d.targetQuat);
        d.ao.material.opacity = clamp(oppExpSmooth, 0.18, 1);
        const isMatch = calledFace > 0 && (d.face === calledFace || (calledFace !== 1 && d.face === 1));
        d.glow.visible = isMatch;
        if (isMatch) {
          d.glow.material.opacity = 0.65 + Math.sin(this.time * 5.2 + i + 2) * 0.18;
        }
      }

      if (this.onGuideUpdate && this.viewW && this.viewH) {
        const frontRimLift = Math.sin(Math.max(0, -hingeRotX)) * CUP_D * 0.55;
        this._guideVec.set(selfBaseX + CUP_W * 0.54, CUP_H * 0.48 + frontRimLift * 0.70, selfBaseZ + 0.35);
        this._guideVec.project(this.camera);
        const sxPx = (this._guideVec.x * 0.5 + 0.5) * this.viewW;
        const syPx = (-this._guideVec.y * 0.5 + 0.5) * this.viewH;
        const gx = clamp(sxPx, this.viewW * 0.56, this.viewW - 80);
        const gy = clamp(syPx, this.viewH * 0.24, this.viewH * 0.66);
        if (Math.abs(gx - this._lastGuideX) > 0.25 || Math.abs(gy - this._lastGuideY) > 0.25) {
          this._lastGuideX = gx;
          this._lastGuideY = gy;
          this.onGuideUpdate({ x: gx, y: gy });
        }
      }

      if (this.onOppPosUpdate && this.viewW && this.viewH) {
        if (showOpp && (isDualRev || camOpen <= 0.35)) {
          // Anchor compact nameplate right beneath the front edge of the LEFT parallel opponent cup
          this._oppVec.set(oppBaseX, 0, CUP_D * 0.5 + 0.35);
          this._oppVec.project(this.camera);
          const ox = clamp((this._oppVec.x * 0.5 + 0.5) * this.viewW, 60, this.viewW * 0.48);
          const oy = clamp((-this._oppVec.y * 0.5 + 0.5) * this.viewH, 96, this.viewH * 0.74);
          if (!this._lastOppVis || Math.abs(ox - this._lastOppX) > 0.35 || Math.abs(oy - this._lastOppY) > 0.35) {
            this._lastOppVis = true;
            this._lastOppX = ox;
            this._lastOppY = oy;
            this.onOppPosUpdate({ x: ox, y: oy, visible: true });
          }
        } else if (this._lastOppVis) {
          this._lastOppVis = false;
          this.onOppPosUpdate({ x: this._lastOppX, y: this._lastOppY, visible: false });
        }
      }
    }

    destroy() {
      this.running = false;
      cancelAnimationFrame(this.rafId);
      if (this.renderer) {
        this.renderer.dispose();
      }
    }
  }

  class PorcelainDiceStage {
    constructor(opts) {
      this.mount3d = opts.mount3d;
      this.errorEl = opts.errorEl || null;
      this.onGuideUpdate = opts.onGuideUpdate || null;
      this.onOppPosUpdate = opts.onOppPosUpdate || null;
      this.onProgress = opts.onProgress || (() => {});
      const initDice = Array.isArray(opts.initialDice) && opts.initialDice.length > 0
        ? opts.initialDice.slice(0, 5)
        : cryptoRollHand(5);
      this.state = {
        diceValues: initDice,
        layout: computeDiceLayout(Math.max(1, initDice.length)),
        peekProgress: 0,
        peekTilt: 0,
        isRevealed: false,
        isDragging: false,
        shaking: false,
        duelMode: false,
        oppShaking: false,
        oppPeek: 0,
        dualReveal: false,
        dualCalledFace: 0
      };

      this.engine3d = null;
      this.onResizeBound = () => this.sync3DSize();
      window.addEventListener('resize', this.onResizeBound);
      if (window.visualViewport) {
        window.visualViewport.addEventListener('resize', this.onResizeBound);
      }

      this.resizeObserver = null;
      if (typeof ResizeObserver !== 'undefined' && this.mount3d) {
        this.resizeObserver = new ResizeObserver(() => this.sync3DSize());
        this.resizeObserver.observe(this.mount3d);
      }

      this.init3D();
    }

    reportError(err) {
      const msg = err && err.message ? err.message : String(err);
      console.error('[LaiYiJu 3D Error]', err);
      if (this.errorEl) {
        this.errorEl.textContent = `3D 渲染错误：${msg}`;
        this.errorEl.classList.remove('hidden');
      }
      this.onProgress(100);
    }

    init3D() {
      if (!window.THREE) {
        this.reportError(new Error('未加载本地 /libs/three.min.js'));
        return;
      }
      if (!this.mount3d) {
        this.reportError(new Error('找不到 #dice-stage-3d 容器'));
        return;
      }
      try {
        this.engine3d = new PorcelainDice3D(
          this.mount3d,
          this.state,
          this.onGuideUpdate,
          (err) => this.reportError(err),
          this.onProgress,
          this.onOppPosUpdate
        );
        if (this.errorEl) {
          this.errorEl.classList.add('hidden');
          this.errorEl.textContent = '';
        }
      } catch (err) {
        this.reportError(err);
      }
    }

    setDiceValues(vals, relayout = false) {
      this.state.diceValues = Array.isArray(vals) && vals.length > 0 ? vals.slice(0, 5) : cryptoRollHand(5);
      if (relayout) {
        this.state.layout = computeDiceLayout(Math.max(1, this.state.diceValues.length));
      }
      if (this.engine3d) {
        if (relayout) this.engine3d.applyLayout(this.state.layout);
        this.engine3d.applyValues(this.state.diceValues);
        if (relayout) this.engine3d.triggerScatter();
      }
    }

    setPeekProgress(p, isDragging = false, tilt = 0) {
      this.state.peekProgress = clamp(p, 0, 1);
      this.state.peekTilt = clamp(Number(tilt) || 0, -1, 1);
      this.state.isDragging = !!isDragging;
    }

    setRevealed(revealed) {
      this.state.isRevealed = !!revealed;
      this.state.peekProgress = revealed ? 1 : 0;
      this.state.isDragging = false;
    }

    setShaking(shaking) {
      this.state.shaking = !!shaking;
    }

    setDuelMode(active) {
      this.state.duelMode = !!active;
      if (!active) {
        this.state.oppShaking = false;
        this.state.oppPeek = 0;
        this.state.dualReveal = false;
        this.state.dualCalledFace = 0;
      }
    }

    setOpponentShaking(shaking) {
      this.state.oppShaking = !!shaking;
    }

    setOpponentPeek(peek) {
      this.state.oppPeek = clamp(Number(peek) || 0, 0, 1);
    }

    triggerPoke(target) {
      if (this.engine3d) this.engine3d.triggerPoke(target);
    }

    setDualReveal(active, oppDice = null, calledFace = 0) {
      this.state.dualReveal = !!active;
      this.state.dualCalledFace = active ? (Number(calledFace) || 0) : 0;
      if (active && this.engine3d && Array.isArray(oppDice) && oppDice.length > 0) {
        this.engine3d.applyOpponentDice(oppDice, computeDiceLayout(oppDice.length));
      }
    }

    hitTestOpponentCup(clientX, clientY) {
      return this.engine3d ? this.engine3d.hitTestOpponentCup(clientX, clientY) : false;
    }

    hitTestSelfCup(clientX, clientY) {
      return this.engine3d ? this.engine3d.hitTestSelfCup(clientX, clientY) : false;
    }

    getCameraState() {
      if (!this.engine3d) return { state: 'solo', isDuel: !!this.state.duelMode, openT: 0 };
      return {
        state: this.engine3d.camState,
        isDuel: !!this.state.duelMode,
        openT: this.engine3d.smoothOpen
      };
    }

    triggerScatter() {
      this.state.layout = computeDiceLayout(Math.max(1, this.state.diceValues.length));
      if (this.engine3d) {
        this.engine3d.applyLayout(this.state.layout);
        this.engine3d.triggerScatter();
      }
    }

    sync3DSize() {
      this.resize();
    }

    resize() {
      if (this.engine3d) this.engine3d.resize();
    }

    destroy() {
      window.removeEventListener('resize', this.onResizeBound);
      if (window.visualViewport) {
        window.visualViewport.removeEventListener('resize', this.onResizeBound);
      }
      if (this.resizeObserver) {
        this.resizeObserver.disconnect();
        this.resizeObserver = null;
      }
      if (this.engine3d) this.engine3d.destroy();
    }
  }

  window.PorcelainDiceStage = PorcelainDiceStage;
})();
