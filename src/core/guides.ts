// The guide frames and the geometry that maps them onto a photo. The camera
// preview fills its stage in "cover" mode, so the photo is larger than what
// the person sees; the crop keeps the region under the guide plus a margin,
// in the photo's own pixels. Same guides and margin as @verifner/web.

export interface Guide {
  /** Width / height of the cut-out. */
  ratio: number;
  /** Fraction of the stage width the cut-out spans. */
  span: number;
  oval: boolean;
}

export const GUIDES: Record<'cni' | 'cni_old' | 'passport' | 'selfie', Guide> =
  {
    cni: { ratio: 85.6 / 54, span: 0.9, oval: false },
    // The paper CNI: one page, taller than wide, photographed open.
    cni_old: { ratio: 0.72, span: 0.78, oval: false },
    passport: { ratio: 125 / 88, span: 0.9, oval: false },
    selfie: { ratio: 0.78, span: 0.7, oval: true },
  };

/** Fraction of the guide's size kept around it when a document is cropped. */
export const CROP_MARGIN = 0.08;

export interface Size {
  width: number;
  height: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The cut-out in stage coordinates, centred. A guide too tall for the stage
 * (a landscape phone, a short stage) shrinks to fit the height.
 */
export function guideRect(stage: Size, guide: Guide): Rect {
  let width = stage.width * guide.span;
  let height = width / guide.ratio;
  const maxH = stage.height * 0.9;
  if (height > maxH) {
    height = maxH;
    width = height * guide.ratio;
  }
  return {
    x: (stage.width - width) / 2,
    y: (stage.height - height) / 2,
    width,
    height,
  };
}

/**
 * The region of an image shown in "cover" mode on `stage` that sits under
 * the guide, grown by `margin` of the guide's size on every side and clamped
 * to the image. Integers, in image pixels.
 */
export function cropRegion(
  stage: Size,
  image: Size,
  guide: Guide,
  margin = CROP_MARGIN
): Rect {
  const scale = Math.max(
    stage.width / image.width,
    stage.height / image.height
  );
  // Image pixels hidden on each side by the cover fit.
  const hiddenX = (image.width * scale - stage.width) / 2 / scale;
  const hiddenY = (image.height * scale - stage.height) / 2 / scale;
  const g = guideRect(stage, guide);
  const mx = g.width * margin;
  const my = g.height * margin;
  const x0 = Math.max(0, hiddenX + (g.x - mx) / scale);
  const y0 = Math.max(0, hiddenY + (g.y - my) / scale);
  const x1 = Math.min(image.width, hiddenX + (g.x + g.width + mx) / scale);
  const y1 = Math.min(image.height, hiddenY + (g.y + g.height + my) / scale);
  const x = Math.floor(x0);
  const y = Math.floor(y0);
  return {
    x,
    y,
    width: Math.max(1, Math.floor(x1) - x),
    height: Math.max(1, Math.floor(y1) - y),
  };
}

/** The part of an image shown in "cover" mode on `stage`: what the person sees. Integers, in image pixels. */
export function visibleRegion(stage: Size, image: Size): Rect {
  const scale = Math.max(
    stage.width / image.width,
    stage.height / image.height
  );
  const width = Math.min(image.width, Math.round(stage.width / scale));
  const height = Math.min(image.height, Math.round(stage.height / scale));
  return {
    x: Math.floor((image.width - width) / 2),
    y: Math.floor((image.height - height) / 2),
    width,
    height,
  };
}

/** `size` scaled down so its long edge is at most `maxEdge` (never up). */
export function fitWithin(size: Size, maxEdge: number): Size {
  const scale = Math.min(1, maxEdge / Math.max(size.width, size.height));
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}
