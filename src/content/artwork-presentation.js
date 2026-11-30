const safeAdjustment = (value) => typeof value === 'number' && Number.isFinite(value) ? Math.max(0.5, Math.min(1.5, value)) : 1;

export function artworkImageStyle(work) {
  const { brightness, contrast } = work?.imageAdjustments || {};
  return { filter: `brightness(${safeAdjustment(brightness)}) contrast(${safeAdjustment(contrast)})` };
}

export function artworkTextStyle(work) {
  return { '--artwork-copy-font': work?.detailsFont === 'serif'
    ? '"Bodoni Moda", "Bodoni 72", Georgia, serif'
    : '"DM Sans", sans-serif' };
}
