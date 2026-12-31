// Classic script shared by the worker and the Node tests. All coordinates are pixels.
globalThis.segmentPlant = function segmentPlant(cv, rgba, width, height, sensitivity = 50) {
  if (![width, height].every(n => Number.isInteger(n) && n > 0 && n <= 1280)) {
    throw new RangeError('Ukuran analisis harus antara 1 dan 1.280 piksel per sisi.');
  }
  if (!(rgba instanceof Uint8ClampedArray) || rgba.length !== width * height * 4) {
    throw new TypeError('Data RGBA tidak sesuai dengan ukuran gambar.');
  }
  if (!Number.isFinite(sensitivity) || sensitivity < 0 || sensitivity > 100) {
    throw new RangeError('Sensitivitas harus antara 0 dan 100.');
  }

  const mats = [];
  function keep(mat) {
    mats.push(mat);
    return mat;
  }
  try {
    const source = keep(cv.matFromArray(height, width, cv.CV_8UC4, rgba));
    const rgb = keep(new cv.Mat());
    const hsv = keep(new cv.Mat());
    cv.cvtColor(source, rgb, cv.COLOR_RGBA2RGB);
    cv.cvtColor(rgb, hsv, cv.COLOR_RGB2HSV);

    // OpenCV 8-bit HSV uses hue in half-degrees. Increase the accepted
    // range monotonically, including paler and darker greens at high settings.
    const lower = keep(cv.matFromArray(3, 1, cv.CV_64F, [
      Math.round(37 - .06 * sensitivity),
      Math.round(78 - .60 * sensitivity),
      Math.round(60 - .36 * sensitivity)
    ]));
    const upper = keep(cv.matFromArray(3, 1, cv.CV_64F, [Math.round(72 + .16 * sensitivity), 255, 255]));
    const selected = keep(new cv.Mat());
    cv.inRange(hsv, lower, upper, selected);
    const raw = selected.data;
    for (let i = 0; i < raw.length; i++) {
      if (rgba[i * 4 + 3] < 128) raw[i] = 0;
    }

    // Opening removes specks without filling gaps between leaves or holes.
    const kernel = keep(cv.getStructuringElement(cv.MORPH_ELLIPSE, new cv.Size(3, 3)));
    cv.morphologyEx(selected, selected, cv.MORPH_OPEN, kernel);
    const labels = keep(new cv.Mat());
    const stats = keep(new cv.Mat());
    const centroids = keep(new cv.Mat());
    cv.connectedComponentsWithStats(selected, labels, stats, centroids, 8, cv.CV_32S);

    // Keep all substantial components. Count actual selected pixels, including
    // neither holes nor the empty space inside the enclosing rectangle.
    const minArea = Math.max(9, Math.ceil(width * height / 10000));
    const mask = selected.data;
    const ids = labels.data32S;
    const sizes = stats.data32S;
    const stride = stats.cols;
    const hue = hsv.data;
    const colors = {yellowGreen:0, green:0, blueGreen:0};
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      if (sizes[ids[i] * stride + cv.CC_STAT_AREA] < minArea) {
        mask[i] = 0;
        continue;
      }
      const h = hue[3 * i];
      if (h < 45) colors.yellowGreen++;
      else if (h < 75) colors.green++;
      else colors.blueGreen++;
    }
    const area = colors.yellowGreen + colors.green + colors.blueGreen;
    const box = area ? cv.boundingRect(selected) : null;
    const touchesEdge = !!box && (box.x === 0 || box.y === 0 ||
      box.x + box.width === width || box.y + box.height === height);

    // Inner contour includes cut edges at the frame and edges of holes.
    const outline = keep(new cv.Mat());
    cv.erode(selected, outline, kernel, new cv.Point(-1, -1), 1, cv.BORDER_CONSTANT, new cv.Scalar(0));
    cv.subtract(selected, outline, outline);
    // Only detached copies may outlive the WebAssembly matrices.
    return {mask:selected.data.slice(), outline:outline.data.slice(), area, box, colors, touchesEdge};
  } finally {
    for (const mat of mats) mat.delete();
  }
};
