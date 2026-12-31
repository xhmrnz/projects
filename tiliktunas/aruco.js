// Shared by the classic Web Worker and Node tests. Only TilikTunas's printed ID 0 sets a scale.
globalThis.detectFloraMarker = function detectFloraMarker(cv, rgba, width, height) {
  if (!cv?.aruco_ArucoDetector || cv.DICT_4X4_50 == null ||
      !(rgba instanceof Uint8ClampedArray) || rgba.length !== width * height * 4) {
    return {status:'unsupported'};
  }

  const objects = [];
  function keep(object) {
    objects.push(object);
    return object;
  }

  try {
    const source = keep(cv.matFromArray(height, width, cv.CV_8UC4, rgba));
    const gray = keep(new cv.Mat());
    cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
    // Invisible RGB pixels must not create a marker in transparent images.
    const pixels = gray.data;
    for (let i = 0; i < pixels.length; i++) {
      if (rgba[4 * i + 3] < 128) pixels[i] = 255;
    }

    const dictionary = keep(cv.getPredefinedDictionary(cv.DICT_4X4_50));
    const params = keep(new cv.aruco_DetectorParameters());
    if (cv.CORNER_REFINE_SUBPIX != null && 'cornerRefinementMethod' in params) {
      params.cornerRefinementMethod = cv.CORNER_REFINE_SUBPIX;
    }
    const refine = keep(new cv.aruco_RefineParameters(10, 3, true));
    const detector = keep(new cv.aruco_ArucoDetector(dictionary, params, refine));
    const corners = keep(new cv.MatVector());
    const ids = keep(new cv.Mat());
    const rejected = keep(new cv.MatVector());
    detector.detectMarkers(gray, corners, ids, rejected);

    const matches = ids.data32S;
    const index = matches.indexOf(0);
    if (index < 0) return {status:'missing'};
    if (matches.lastIndexOf(0) !== index) return {status:'multiple'};

    // Keep OpenCV's decoded corner order. Convert pixel centers at integer
    // coordinates to canvas coordinates, where the first pixel spans [0,1].
    const points = keep(corners.get(index)).data32F;
    const quad = Array.from({length:4}, (_, i) => ({
      x: points[2 * i] + .5,
      y: points[2 * i + 1] + .5
    }));
    return {status:'found', corners:quad};
  } catch {
    // Detection is optional. An OpenCV failure must not interrupt segmentation.
    return {status:'unsupported'};
  } finally {
    for (const object of objects.reverse()) object.delete();
  }
};
