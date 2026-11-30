export function isCompactInspection(width, height, viewportHeight = height) {
  // Match the page's landscape CSS, not only the room's height after its header.
  return width <= 760 && !(viewportHeight <= 600 && width > viewportHeight);
}

export function galleryVerticalFov(width, height, coarsePointer = false) {
  const aspect = width / Math.max(1, height);
  // A narrower landscape lens enlarges the centre print and avoids the stretched
  // side walls of a wide-angle view. Desktop and portrait retain their lens.
  if (coarsePointer && height <= 600 && aspect >= 1.2) return 35;
  return Math.max(47, Math.min(100, 2 * Math.atan(5.1 / (2 * 13.8 * aspect * .9)) * 180 / Math.PI));
}
