// Pure planar geometry. Image coordinates describe pixel edges, with (0, 0)
// at the upper left. No canvas resampling is needed to measure the mask.
globalThis.FloraMeasure = (() => {
  const tr = globalThis.tr || (id => id);
  const unstable = tr('Perspektif terlalu miring. Ambil ulang foto tegak lurus bidang penanda.','The angle is too steep. Retake the photo perpendicular to the marker.');
  const length = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
  const rectangle = (x, y, right, bottom) => [
    {x, y}, {x:right, y}, {x:right, y:bottom}, {x, y:bottom}
  ];

  function checkPoint(point, width, height) {
    if (!Number.isFinite(point?.x) || !Number.isFinite(point.y) ||
        point.x < 0 || point.x > width || point.y < 0 || point.y > height) {
      throw Error(tr('Pilih titik di dalam gambar.','Select a point inside the image.'));
    }
  }

  function inverse([a,b,c,d,e,f,g,h,i]) {
    const adj = [
      e*i-f*h, c*h-b*i, b*f-c*e,
      f*g-d*i, a*i-c*g, c*d-a*f,
      d*h-e*g, b*g-a*h, a*e-b*d
    ];
    const det = a*adj[0] + b*adj[3] + c*adj[6];
    if (!Number.isFinite(det) || det <= 0) throw Error(unstable);
    return adj.map(value => value / det);
  }

  // Homography taking the unit square to the four observed corners, in
  // canonical marker order. The image y-axis points down, so turns are positive.
  function markerMap(points) {
    const sides = points.map((p, i) => length(p, points[(i+1)%4]));
    if (Math.min(...sides) < 32) throw Error(tr('Perbesar penanda ArUco agar setiap sisi mencapai 32 piksel.','Enlarge the ArUco marker so each side is at least 32 pixels.'));
    if (Math.max(...sides) > 4 * Math.min(...sides)) throw Error(unstable);
    for (let i = 0; i < 4; i++) {
      const turn = cross(points[i], points[(i+1)%4], points[(i+2)%4]);
      if (turn < 0.2 * sides[i] * sides[(i+1)%4]) throw Error(unstable);
    }
    const [a,b,c,d] = points;
    const u = {x:b.x-c.x, y:b.y-c.y};
    const v = {x:d.x-c.x, y:d.y-c.y};
    const dx = a.x-b.x+c.x-d.x;
    const dy = a.y-b.y+c.y-d.y;
    const det = u.x*v.y-u.y*v.x;
    const g = (dx*v.y-dy*v.x) / det;
    const h = (dy*u.x-dx*u.y) / det;
    return [
      b.x*(1+g)-a.x, d.x*(1+h)-a.x, a.x,
      b.y*(1+g)-a.y, d.y*(1+h)-a.y, a.y,
      g, h, 1
    ];
  }

  // A linear denominator reaches its extrema at the corners. Refuse frames
  // that cross the horizon or approach it closely enough to amplify errors.
  function checkPlane(matrix, corners) {
    const z = corners.map(({x,y}) => matrix[6]*x + matrix[7]*y + matrix[8]);
    const max = Math.max(...z);
    if (!Number.isFinite(max) || max <= 0 || Math.min(...z) < max / 8) throw Error(unstable);
  }

  function project(matrix, x, y) {
    const z = matrix[6]*x + matrix[7]*y + matrix[8];
    return {
      x:(matrix[0]*x + matrix[1]*y + matrix[2]) / z,
      y:(matrix[3]*x + matrix[4]*y + matrix[5]) / z
    };
  }

  function calibration(input, width, height) {
    if (![width, height].every(n => Number.isSafeInteger(n) && n > 0)) {
      throw Error(tr('Ukuran gambar tidak valid.','Invalid image dimensions.'));
    }
    const {method, cm, points} = input || {};
    if (!Number.isFinite(cm) || cm < .1 || cm > 1000) {
      throw Error(tr('Masukkan panjang acuan antara 0,1 dan 1.000 cm.','Enter a reference length between 0.1 and 1,000 cm.'));
    }
    if (!['manual','aruco'].includes(method) || !Array.isArray(points) ||
        points.length !== (method === 'manual' ? 2 : 4)) {
      throw Error(tr('Lengkapi titik kalibrasi pada gambar.','Complete the calibration points in the image.'));
    }
    for (const p of points) checkPoint(p, width, height);
    if (method === 'manual') {
      const pixels = length(points[0], points[1]);
      if (pixels < 20) throw Error(tr('Pisahkan kedua titik acuan setidaknya 20 piksel.','Place the reference points at least 20 pixels apart.'));
      const identity = [1,0,0, 0,1,0, 0,0,1];
      return {scale:cm/pixels, toPlane:identity, toImage:identity};
    }
    const toImage = markerMap(points);
    const toPlane = inverse(toImage);
    checkPlane(toPlane, rectangle(0, 0, width, height));
    return {scale:cm, toPlane, toImage};
  }

  function distance(a, b, input, width, height) {
    const {scale, toPlane} = calibration(input, width, height);
    checkPoint(a, width, height);
    checkPoint(b, width, height);
    const cm = scale * length(project(toPlane, a.x, a.y), project(toPlane, b.x, b.y));
    if (!Number.isFinite(cm) || cm <= 0) throw Error(tr('Pilih dua titik ukur yang berbeda.','Select two different measurement points.'));
    return cm;
  }

  function analyze(mask, width, height, input) {
    const {scale, toPlane, toImage} = calibration(input, width, height);
    if (!(mask instanceof Uint8Array) || mask.length !== width * height) {
      throw Error(tr('Masker tidak sesuai dengan ukuran gambar.','The mask dimensions do not match the image.'));
    }
    let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity, area = 0;
    // Each horizontal run of selected pixels is a rectangle. Its projected
    // quadrilateral covers exactly those pixels, excluding gaps and holes.
    for (let y = 0; y < height; y++) {
      const offset = y * width;
      for (let x = 0; x < width;) {
        if (mask[offset+x] === 0) { x++; continue; }
        if (mask[offset+x] !== 255) throw Error(tr('Gunakan masker hitam putih.','Use a black-and-white mask.'));
        const start = x;
        while (x < width && mask[offset+x] === 255) x++;
        const a = project(toPlane, start, y);
        const b = project(toPlane, x, y);
        const c = project(toPlane, x, y+1);
        const d = project(toPlane, start, y+1);
        left = Math.min(left, a.x, b.x, c.x, d.x);
        top = Math.min(top, a.y, b.y, c.y, d.y);
        right = Math.max(right, a.x, b.x, c.x, d.x);
        bottom = Math.max(bottom, a.y, b.y, c.y, d.y);
        area += (cross(a,b,c) + cross(a,c,d)) / 2;
      }
    }
    if (!area) throw Error(tr('Belum ada area terpilih untuk diukur.','No area selected for measurement.'));
    const bounds = rectangle(left, top, right, bottom);
    checkPlane(toImage, bounds);
    return {
      widthCm:(right - left) * scale,
      lengthCm:(bottom - top) * scale,
      areaCm2:area * scale * scale,
      frame:bounds.map(({x,y}) => project(toImage, x, y))
    };
  }

  return Object.freeze({analyze, distance});
})();
