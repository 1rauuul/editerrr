export type Format = "4:5" | "1:1" | "9:16";

export const FORMATS: Record<Format, { w: number; h: number; label: string; hint: string }> = {
  "4:5": { w: 1080, h: 1350, label: "4:5", hint: "Feed de Instagram" },
  "1:1": { w: 1080, h: 1080, label: "1:1", hint: "Publicación cuadrada" },
  "9:16": { w: 1080, h: 1920, label: "9:16", hint: "Historias y TikTok" },
};

export const MAX_CANVASES = 35;

export type Crop = { x: number; y: number; w: number; h: number };

export type Photo = {
  id: string;
  url: string;
  thumbUrl: string;
  width: number;
  height: number;
};

export type Selection = {
  id: string;
  photoId: string;
  crop: Crop;
  singleHalf: boolean;
};
export type HalfInstance = { id: string; selectionId: string };
export type Canvas = { id: string; left: HalfInstance; right: HalfInstance | null };

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function ratioOf(format: Format) {
  return FORMATS[format].w / FORMATS[format].h;
}

// Una foto nueva rellena la derecha vacía del último lienzo; si no hay hueco,
// empieza un lienzo y se recorta como una sola mitad.
export function fillsLastRight(canvases: Canvas[]): boolean {
  return canvases.length > 0 && canvases[canvases.length - 1].right === null;
}

// Al agregar una foto se completa la derecha vacía del último lienzo y siempre
// se abre uno nuevo con la foto como cabeza. La cadena rota no se repara.
export function appendPhoto(canvases: Canvas[], selectionId: string): Canvas[] {
  const next = canvases.slice();
  if (fillsLastRight(next)) {
    const last = next[next.length - 1];
    next[next.length - 1] = { ...last, right: { id: uid(), selectionId } };
  }
  next.push({ id: uid(), left: { id: uid(), selectionId }, right: null });
  return next;
}

export function removeHalf(canvases: Canvas[], canvasId: string, side: "left" | "right"): Canvas[] {
  if (side === "left") return canvases.filter((c) => c.id !== canvasId);
  return canvases.map((c) => (c.id === canvasId ? { ...c, right: null } : c));
}

// Región más grande con la proporción del lienzo que cabe en la foto.
export function initialCrop(imgW: number, imgH: number, ratio: number): Crop {
  let w = imgW;
  let h = w / ratio;
  if (h > imgH) {
    h = imgH;
    w = h * ratio;
  }
  return { x: (imgW - w) / 2, y: (imgH - h) / 2, w, h };
}

export function clampCrop(c: Crop, imgW: number, imgH: number): Crop {
  return {
    ...c,
    x: Math.min(Math.max(c.x, 0), Math.max(0, imgW - c.w)),
    y: Math.min(Math.max(c.y, 0), Math.max(0, imgH - c.h)),
  };
}

// La aparición a la derecha muestra la mitad izquierda del recorte y la
// aparición a la izquierda la derecha, salvo la cabeza del primer lienzo.
export function halfForCanvas(isFirstCanvas: boolean, isLeftHalf: boolean): "left" | "right" {
  return !isLeftHalf || isFirstCanvas ? "left" : "right";
}

export function cropHalf(crop: Crop, half: "left" | "right"): Crop {
  return { x: crop.x + (half === "right" ? crop.w / 2 : 0), y: crop.y, w: crop.w / 2, h: crop.h };
}

// Un recorte de una sola mitad se muestra entero; el resto se parte según su
// aparición.
export function cropForCanvas(
  crop: Crop,
  singleHalf: boolean,
  isFirstCanvas: boolean,
  isLeftHalf: boolean,
): Crop {
  return singleHalf ? crop : cropHalf(crop, halfForCanvas(isFirstCanvas, isLeftHalf));
}

// Ancho de salida: hasta 2160 (2× el nativo) sin superar el ancho del recorte
// original, para no inventar detalle al ampliar.
export function exportWidth(
  canvas: Canvas,
  selections: Record<string, Selection>,
  photos: Record<string, Photo>,
  max = 2160,
): number {
  const widths: number[] = [];
  for (const inst of [canvas.left, canvas.right]) {
    if (!inst) continue;
    const selection = selections[inst.selectionId];
    const photo = selection && photos[selection.photoId];
    if (selection && photo) widths.push(selection.crop.w * (selection.singleHalf ? 2 : 1));
  }
  if (!widths.length) return max;
  return Math.max(1, Math.floor(Math.min(max, Math.min(...widths))));
}

export type StretchFormat = "9:16" | "2:3";

export const STRETCH_FORMATS: Record<StretchFormat, { w: number; h: number }> = {
  "9:16": { w: 1080, h: 1920 },
  "2:3": { w: 1080, h: 1620 },
};

export const STRETCH_FORMAT_LIST: StretchFormat[] = ["9:16", "2:3"];

export function stretchRatio(format: StretchFormat) {
  return STRETCH_FORMATS[format].w / STRETCH_FORMATS[format].h;
}

// Salida de Stretch: ancho nativo hasta 2160 y alto según el formato destino.
export function stretchSize(imgW: number, format: StretchFormat = "9:16", max = 2160) {
  const width = Math.max(1, Math.floor(Math.min(max, imgW)));
  const { w, h } = STRETCH_FORMATS[format];
  return { width, height: Math.round((width * h) / w) };
}

export type LayoutFormat = "9:16" | "4:5";

export const LAYOUT_FORMATS: LayoutFormat[] = ["9:16", "4:5"];

export type LayoutVariant = "3h" | "2h" | "2v";

export const LAYOUT_VARIANTS: { id: LayoutVariant; label: string }[] = [
  { id: "3h", label: "3 horizontales" },
  { id: "2h", label: "2 horizontales" },
  { id: "2v", label: "2 verticales" },
];

export type LayoutBand = { photo: Photo; crop: Crop };
export type LayoutBands = (LayoutBand | null)[];

export type LayoutCanvas = { format: LayoutFormat; variant: LayoutVariant; bands: LayoutBands };

export function layoutBandCount(variant: LayoutVariant) {
  return variant === "3h" ? 3 : 2;
}

export function layoutIsVertical(variant: LayoutVariant) {
  return variant === "2v";
}

// Proporción de una franja: el lienzo dividido en filas o en dos columnas.
export function layoutBandRatio(format: LayoutFormat, variant: LayoutVariant = "3h") {
  const columns = layoutIsVertical(variant) ? 2 : 1;
  const rows = layoutIsVertical(variant) ? 1 : layoutBandCount(variant);
  return FORMATS[format].w / columns / (FORMATS[format].h / rows);
}

// Copia la primera franja a todas. Las copias comparten la foto original;
// cada franja guarda su propio recorte al editarlo.
export function repeatFirstBand(bands: LayoutBands): LayoutBands {
  const first = bands[0];
  if (!first) return bands;
  return bands.map(() => first);
}

// Salida del Layout: ancho hasta 2160 sin superar el recorte más estrecho y
// alto según el formato completo.
export function layoutSize(
  bands: LayoutBands,
  format: LayoutFormat,
  variant: LayoutVariant = "3h",
  max = 2160,
) {
  const widths = bands.flatMap((band) => (band ? [band.crop.w] : []));
  // Las franjas verticales ocupan media anchura, así que el lienzo puede ser
  // el doble del recorte más estrecho sin ampliarlo.
  const columns = layoutIsVertical(variant) ? 2 : 1;
  const width = widths.length
    ? Math.max(1, Math.floor(Math.min(max, Math.min(...widths) * columns)))
    : max;
  return { width, height: Math.round((width * FORMATS[format].h) / FORMATS[format].w) };
}
