function colorDistance(rgb1, rgb2) {
  return Math.sqrt(
    (rgb1[0] - rgb2[0]) ** 2 +
      (rgb1[1] - rgb2[1]) ** 2 +
      (rgb1[2] - rgb2[2]) ** 2,
  );
}

function getColorName(cell, mode, allowRed = true) {
  const mean = cv.mean(cell);
  const { red, purple, green, empty } = colorSets[mode];

  let bestColor = "white";
  let minDistance = colorDistance(mean, empty);

  if (colorDistance(mean, green) < minDistance) {
    minDistance = colorDistance(mean, green);
    bestColor = "green";
  }
  if (colorDistance(mean, purple) < minDistance) {
    minDistance = colorDistance(mean, purple);
    bestColor = "purple";
  }
  if (allowRed && colorDistance(mean, red) < minDistance) {
    minDistance = colorDistance(mean, red);
    bestColor = "red";
  }

  return bestColor;
}

function findBoardCoordinates(src) {
  let P1x, P1y, P2x, P2y;

  for (let y = 0; y < src.rows; y++) {
    let color = src.ucharPtr(y, Math.round(src.cols * 0.8));

    if (colorDistance(color, targetTop) < targetDistance) {
      P1y = y;
      break;
    }
  }

  const notFound = {
    P1x, P1y, P2x, P2y, point1: null, point2: null, ratio: NaN, isValid: false,
  };
  if (P1y === undefined) return notFound;

  for (let x = Math.round(src.cols * 0.35); x > 0; x--) {
    let color = src.ucharPtr(P1y, x);

    if (colorDistance(color, targetTop) >= targetDistance + targetDelta) {
      P1x = x;
      break;
    }
  }

  for (let y = src.rows - 1; y > 0; y--) {
    let color = src.ucharPtr(y, Math.round(src.cols * 0.75));

    if (colorDistance(color, targetBottom) < targetDistance) {
      P2y = y;
      break;
    }
  }

  if (P2y === undefined || P1x === undefined) {
    return { ...notFound, P1x, P2y };
  }

  for (let x = Math.round(src.cols * 0.75); x < src.cols; x++) {
    let color = src.ucharPtr(P2y, x);

    if (colorDistance(color, targetBottom) >= targetDistance + targetDelta) {
      P2x = x;
      break;
    }
  }

  if (P2x === undefined) return { ...notFound, P1x, P2y };

  let point1 = new cv.Point(P1x, P1y);
  let point2 = new cv.Point(P2x, P2y);
  let ratio = (P2x - P1x) / (P2y - P1y);
  let isValid = Math.abs(ratio - 0.749) <= 0.1;

  return { P1x, P1y, P2x, P2y, point1, point2, ratio, isValid };
}
