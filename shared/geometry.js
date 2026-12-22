/**
 * Real-time 2D convex polygon clipping & slicing physics utilities.
 * Uses classic global namespace (window.PolyMath) so the app works
 * identically under both file:// and http://localhost with zero build step.
 */
(function (global) {
  'use strict';

  const EPS = 1e-6;

  function signedArea(poly) {
    if (!poly || poly.length < 3) return 0;
    let sum = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      sum += a.x * b.y - b.x * a.y;
    }
    return sum * 0.5;
  }

  function area(poly) {
    return Math.abs(signedArea(poly));
  }

  function ensureCCW(poly) {
    if (signedArea(poly) < 0) {
      return poly.slice().reverse();
    }
    return poly;
  }

  function centroid(poly) {
    if (!poly || poly.length === 0) return { x: 0, y: 0 };
    const sa = signedArea(poly);
    if (Math.abs(sa) < EPS) {
      let sx = 0, sy = 0;
      for (const p of poly) { sx += p.x; sy += p.y; }
      return { x: sx / poly.length, y: sy / poly.length };
    }
    let cx = 0, cy = 0;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const cross = a.x * b.y - b.x * a.y;
      cx += (a.x + b.x) * cross;
      cy += (a.y + b.y) * cross;
    }
    const factor = 1 / (6 * sa);
    return { x: cx * factor, y: cy * factor };
  }

  function bbox(poly) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of poly) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
  }

  function dedupe(poly) {
    if (poly.length < 3) return [];
    const out = [];
    for (let i = 0; i < poly.length; i++) {
      const p = poly[i];
      const prev = out.length > 0 ? out[out.length - 1] : null;
      if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 0.05) {
        out.push(p);
      }
    }
    while (out.length >= 2) {
      const first = out[0];
      const last = out[out.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) <= 0.05) {
        out.pop();
      } else {
        break;
      }
    }
    return out.length >= 3 ? ensureCCW(out) : [];
  }

  /**
   * Clips a convex polygon against the half-plane defined by
   * side * cross(lineDir, point - lineOrigin) >= 0.
   */
  function clipHalfPlane(poly, ox, oy, dx, dy, side) {
    if (!poly || poly.length < 3) return [];
    const out = [];
    const n = poly.length;
    for (let i = 0; i < n; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % n];
      const da = side * (dx * (a.y - oy) - dy * (a.x - ox));
      const db = side * (dx * (b.y - oy) - dy * (b.x - ox));
      const aIn = da >= -EPS;
      const bIn = db >= -EPS;

      if (aIn && bIn) {
        out.push({ x: b.x, y: b.y });
      } else if (aIn && !bIn) {
        const t = da / (da - db);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      } else if (!aIn && bIn) {
        const t = da / (da - db);
        out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
        out.push({ x: b.x, y: b.y });
      }
    }
    return dedupe(out);
  }

  /**
   * Splits a convex polygon along infinite line (ox, oy) + t*(dx, dy).
   * Returns null if line misses or creates a negligible sliver.
   */
  function splitPolygon(poly, ox, oy, dx, dy, minFragmentRatio) {
    const len = Math.hypot(dx, dy);
    if (len < EPS) return null;
    const ndx = dx / len;
    const ndy = dy / len;
    const totalArea = area(poly);
    if (totalArea < EPS) return null;

    const left = clipHalfPlane(poly, ox, oy, ndx, ndy, 1);
    const right = clipHalfPlane(poly, ox, oy, ndx, ndy, -1);

    if (left.length < 3 || right.length < 3) return null;
    const la = area(left);
    const ra = area(right);
    const minRatio = minFragmentRatio == null ? 0.004 : minFragmentRatio;
    if (la < totalArea * minRatio || ra < totalArea * minRatio) return null;

    return {
      left,
      right,
      leftArea: la,
      rightArea: ra,
      normal: { x: -ndy, y: ndx },
      dir: { x: ndx, y: ndy }
    };
  }

  /**
   * Minimum signed-distance magnitude from a point (px, py) to infinite line (ox, oy)+t*(dx,dy).
   */
  function distPointToLine(px, py, ox, oy, dx, dy) {
    const len = Math.hypot(dx, dy);
    if (len < EPS) return Infinity;
    return Math.abs(dx * (py - oy) - dy * (px - ox)) / len;
  }

  /**
   * Shortest distance from polygon vertices to line (0 if line intersects polygon).
   */
  function minDistancePolyToLine(poly, ox, oy, dx, dy) {
    const len = Math.hypot(dx, dy);
    if (len < EPS || !poly || poly.length === 0) return Infinity;
    const ndx = dx / len;
    const ndy = dy / len;
    let hasPos = false;
    let hasNeg = false;
    let minD = Infinity;
    for (const p of poly) {
      const s = ndx * (p.y - oy) - ndy * (p.x - ox);
      if (s > 0) hasPos = true;
      if (s < 0) hasNeg = true;
      const ad = Math.abs(s);
      if (ad < minD) minD = ad;
    }
    if (hasPos && hasNeg) return 0;
    return minD;
  }

  function translate(poly, tx, ty) {
    return poly.map(p => ({ x: p.x + tx, y: p.y + ty }));
  }

  /**
   * Builds a clean convex chamfered talisman polygon (great for paper doll).
   */
  function makeTalisman(halfW, halfH, chamfer) {
    const c = Math.min(chamfer, halfW * 0.45, halfH * 0.35);
    return ensureCCW([
      { x: -halfW + c, y: -halfH },
      { x: halfW - c, y: -halfH },
      { x: halfW, y: -halfH + c * 0.7 },
      { x: halfW * 0.94, y: halfH - c * 0.45 },
      { x: halfW - c * 0.75, y: halfH },
      { x: -halfW + c * 0.75, y: halfH },
      { x: -halfW * 0.94, y: halfH - c * 0.45 },
      { x: -halfW, y: -halfH + c * 0.7 }
    ]);
  }

  /**
   * Builds a regular convex octagon (great for Neon Core prism).
   */
  function makeOctagon(radius, rotOffset) {
    const pts = [];
    const offset = rotOffset == null ? Math.PI / 8 : rotOffset;
    for (let i = 0; i < 8; i++) {
      const a = offset + (i * Math.PI * 2) / 8;
      pts.push({ x: Math.cos(a) * radius, y: Math.sin(a) * radius });
    }
    return ensureCCW(pts);
  }

  /**
   * Returns a safe local interior radius (approx distance from centroid to nearest edge).
   */
  function innerRadius(poly) {
    if (!poly || poly.length < 3) return 0;
    const c = centroid(poly);
    let minD = Infinity;
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const b = poly[(i + 1) % poly.length];
      const d = distPointToLine(c.x, c.y, a.x, a.y, b.x - a.x, b.y - a.y);
      if (d < minD) minD = d;
    }
    return minD;
  }

  /**
   * Generates a crisp cut-slash fragment pair or clips against a line of thickness (band).
   * If thickness > 0, removes the thin slice strip itself for dramatic kerf visuals!
   */
  function sliceWithKerf(poly, ox, oy, dx, dy, kerfHalf) {
    const hit = splitPolygon(poly, ox, oy, dx, dy, 0.002);
    if (!hit) return null;

    const { left, right, leftArea, rightArea, normal, dir } = hit;
    const keepLeft = leftArea >= rightArea;
    let kept = keepLeft ? left : right;
    const severed = keepLeft ? right : left;
    const sevSign = keepLeft ? -1 : 1;

    // Optional thin kerf shave off the kept edge so high-energy laser cuts look razor-melted
    if (kerfHalf && kerfHalf > 0.5) {
      const shaved = clipHalfPlane(
        kept,
        ox + normal.x * (keepLeft ? kerfHalf : -kerfHalf),
        oy + normal.y * (keepLeft ? kerfHalf : -kerfHalf),
        dir.x,
        dir.y,
        keepLeft ? 1 : -1
      );
      if (shaved.length >= 3 && area(shaved) > area(kept) * 0.25) {
        kept = shaved;
      }
    }

    return {
      kept,
      severed,
      keptArea: area(kept),
      severedArea: area(severed),
      normal,
      dir,
      severedDir: { x: normal.x * sevSign, y: normal.y * sevSign },
      cutOrigin: { x: ox, y: oy }
    };
  }

  /**
   * Computes a clamped 0..1 integrity percentage and letter rank.
   */
  function computeRank(pct, threshold, cleared, noHit) {
    if (!cleared) return 'F';
    if (noHit && pct >= 99.9) return 'SSS';
    if (pct >= 95) return 'SS';
    if (pct >= 85) return 'S';
    if (pct >= 70) return 'A';
    if (pct >= Math.max(50, threshold + 15)) return 'B';
    return 'C';
  }

  global.PolyMath = {
    signedArea,
    area,
    ensureCCW,
    centroid,
    bbox,
    splitPolygon,
    clipHalfPlane,
    sliceWithKerf,
    distPointToLine,
    minDistancePolyToLine,
    translate,
    makeTalisman,
    makeOctagon,
    innerRadius,
    computeRank
  };
})(window);
