import {
  FORMATS,
  cropForCanvas,
  exportWidth,
  layoutBandCount,
  layoutIsVertical,
  layoutSize,
  stretchSize,
  type Canvas,
  type Crop,
  type Format,
  type HalfInstance,
  type LayoutCanvas,
  type Photo,
  type Selection,
  type StretchFormat,
} from "./model";
import { forgetImage, loadImage } from "./photo";

export type PaintOptions = {
  format: Format;
  first: boolean;
  selections: Record<string, Selection>;
  photos: Record<string, Photo>;
  width: number;
  source: "thumb" | "full";
};

type Layer = { img: HTMLImageElement; src: Crop; left: boolean; release: string | null };

async function tryLoad(url: string) {
  try {
    return await loadImage(url);
  } catch {
    return null;
  }
}

export async function paintCanvas(
  target: HTMLCanvasElement,
  canvas: Canvas,
  opts: PaintOptions,
): Promise<boolean> {
  const { w, h } = FORMATS[opts.format];
  const width = opts.width;
  const height = Math.round((width * h) / w);

  const halves: Array<{ inst: HalfInstance; left: boolean }> = [{ inst: canvas.left, left: true }];
  if (canvas.right) halves.push({ inst: canvas.right, left: false });

  const layers: Layer[] = [];

  for (const { inst, left } of halves) {
    const selection = opts.selections[inst.selectionId];
    const photo = selection && opts.photos[selection.photoId];
    if (!selection || !photo) continue;

    const primary = opts.source === "thumb" ? photo.thumbUrl : photo.url;
    let img = await tryLoad(primary);
    let used = primary;

    // Si el original no se puede decodificar (móviles con poca memoria) se usa la
    // miniatura: mejor una imagen algo blanda que un lienzo en blanco.
    if (!img && primary !== photo.thumbUrl) {
      img = await tryLoad(photo.thumbUrl);
      used = photo.thumbUrl;
    }
    if (!img) continue;

    const k = img.naturalWidth / photo.width;
    const c = selection.crop;
    layers.push({
      img,
      src: cropForCanvas(
        { x: c.x * k, y: c.y * k, w: c.w * k, h: c.h * k },
        selection.singleHalf,
        opts.first,
        left,
      ),
      left,
      release: opts.source === "full" && used === photo.url ? used : null,
    });
  }

  if (!layers.length) return false;

  target.width = width;
  target.height = height;
  const ctx = target.getContext("2d");
  if (!ctx) return false;

  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  for (const layer of layers) {
    ctx.drawImage(
      layer.img,
      layer.src.x,
      layer.src.y,
      layer.src.w,
      layer.src.h,
      layer.left ? 0 : width / 2,
      0,
      width / 2,
      height,
    );
    if (layer.release) forgetImage(layer.release);
  }

  return true;
}

export function fileName(date = new Date()) {
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
  return `edtr-${dd}${mm}-${rand}.jpg`;
}

export async function saveCanvas(
  canvas: Canvas,
  opts: Omit<PaintOptions, "width" | "source">,
) {
  const out = document.createElement("canvas");
  const painted = await paintCanvas(out, canvas, {
    ...opts,
    width: exportWidth(canvas, opts.selections, opts.photos),
    source: "full",
  });
  if (!painted) throw new Error("No se pudieron cargar las fotos del lienzo");
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("No se pudo generar el JPEG");
  await deliver(blob, fileName());
}

// Estira solo la sección 4:5 elegida al formato destino, sin mitades.
export async function saveStretch(photo: Photo, crop: Crop, format: StretchFormat) {
  let img = await tryLoad(photo.url);
  let used = photo.url;
  if (!img && photo.thumbUrl !== photo.url) {
    img = await tryLoad(photo.thumbUrl);
    used = photo.thumbUrl;
  }
  if (!img) throw new Error("No se pudo cargar la imagen");

  // El recorte vive en coordenadas del original; se escala si se usa la miniatura.
  const k = img.naturalWidth / photo.width;
  const src = { x: crop.x * k, y: crop.y * k, w: crop.w * k, h: crop.h * k };
  const { width, height } = stretchSize(crop.w, format);
  const out = document.createElement("canvas");
  out.width = width;
  out.height = height;
  const ctx = out.getContext("2d");
  if (!ctx) throw new Error("No se pudo preparar el lienzo");

  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, src.x, src.y, src.w, src.h, 0, 0, width, height);
  forgetImage(used);

  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("No se pudo generar el JPEG");
  await deliver(blob, fileName());
}

// Tres franjas horizontales o dos franjas en la orientación elegida.
export async function paintLayout(
  target: HTMLCanvasElement,
  canvas: LayoutCanvas,
  opts: { width: number; source: "thumb" | "full" },
): Promise<boolean> {
  const { w, h } = FORMATS[canvas.format];
  const width = opts.width;
  const height = Math.round((width * h) / w);
  const count = layoutBandCount(canvas.variant);
  const vertical = layoutIsVertical(canvas.variant);
  const bands = canvas.bands.slice(0, count);

  const layers: Array<{
    img: HTMLImageElement;
    src: Crop;
    x: number;
    y: number;
    width: number;
    height: number;
    release: string | null;
  }> = [];

  for (const [index, band] of bands.entries()) {
    if (!band) continue;

    const { photo, crop } = band;
    const primary = opts.source === "thumb" ? photo.thumbUrl : photo.url;
    let img = await tryLoad(primary);
    let used = primary;

    // Mismo criterio que el carrusel: si el original no se puede decodificar,
    // se usa la miniatura antes que dejar la franja en blanco.
    if (!img && primary !== photo.thumbUrl) {
      img = await tryLoad(photo.thumbUrl);
      used = photo.thumbUrl;
    }
    if (!img) continue;

    const k = img.naturalWidth / photo.width;
    const x = vertical ? Math.round((index * width) / 2) : 0;
    const right = vertical ? Math.round(((index + 1) * width) / 2) : width;
    const y = vertical ? 0 : Math.round((index * height) / count);
    const bottom = vertical ? height : Math.round(((index + 1) * height) / count);
    layers.push({
      img,
      src: { x: crop.x * k, y: crop.y * k, w: crop.w * k, h: crop.h * k },
      x,
      y,
      width: right - x,
      height: bottom - y,
      release: opts.source === "full" && used === photo.url ? used : null,
    });
  }

  if (!layers.length) return false;

  target.width = width;
  target.height = height;
  const ctx = target.getContext("2d");
  if (!ctx) return false;

  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);

  for (const layer of layers) {
    ctx.drawImage(
      layer.img,
      layer.src.x,
      layer.src.y,
      layer.src.w,
      layer.src.h,
      layer.x,
      layer.y,
      layer.width,
      layer.height,
    );
    if (layer.release) forgetImage(layer.release);
  }

  return true;
}

export async function saveLayout(canvas: LayoutCanvas) {
  const out = document.createElement("canvas");
  const { width } = layoutSize(canvas.bands, canvas.format, canvas.variant);
  const painted = await paintLayout(out, canvas, { width, source: "full" });
  if (!painted) throw new Error("No se pudieron cargar las fotos del lienzo");
  const blob = await new Promise<Blob | null>((resolve) => out.toBlob(resolve, "image/jpeg", 0.9));
  if (!blob) throw new Error("No se pudo generar el JPEG");
  await deliver(blob, fileName());
}

// En iOS el atributo download no funciona en la PWA ni en el navegador, así que
// se usa la hoja nativa. En Android y escritorio se descarga directamente.
async function deliver(blob: Blob, name: string) {
  const file = new File([blob], name, { type: "image/jpeg" });

  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if ((error as DOMException).name === "AbortError") return;
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function isIOS() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}
