import assert from "node:assert/strict";
import {
  appendPhoto,
  clampCrop,
  cropForCanvas,
  cropHalf,
  exportWidth,
  fillsLastRight,
  halfForCanvas,
  initialCrop,
  layoutBandCount,
  layoutBandRatio,
  layoutIsVertical,
  layoutSize,
  removeHalf,
  repeatFirstBand,
  stretchSize,
  type Canvas,
} from "../lib/model.ts";

// Cadena de creación: n fotos producen n lienzos y cada foto aparece dos veces.
let canvases: Canvas[] = [];
canvases = appendPhoto(canvases, "selA");
assert.equal(canvases.length, 1);
assert.equal(canvases[0].left.selectionId, "selA");
assert.equal(canvases[0].right, null);

canvases = appendPhoto(canvases, "selB");
assert.equal(canvases.length, 2);
assert.equal(canvases[0].right?.selectionId, "selB");
assert.equal(canvases[1].left.selectionId, "selB");
assert.notEqual(canvases[0].right?.id, canvases[1].left.id);
assert.equal(canvases[1].right, null);

canvases = appendPhoto(canvases, "selC");
assert.equal(canvases.length, 3);
assert.equal(canvases[1].right?.selectionId, "selC");

// La mitad derecha se borra sin confirmación y el lienzo sobrevive.
const afterRight = removeHalf(canvases, canvases[1].id, "right");
assert.equal(afterRight.length, 3);
assert.equal(afterRight[1].right, null);

// La mitad izquierda se lleva el lienzo completo.
const afterLeft = removeHalf(canvases, canvases[1].id, "left");
assert.equal(afterLeft.length, 2);
assert.ok(!afterLeft.some((c) => c.id === canvases[1].id));

// Al agregar con el último lienzo completo se abre uno nuevo sin tocar el anterior.
const broken = removeHalf(canvases, canvases[2].id, "left");
assert.equal(broken.length, 2);
const appended = appendPhoto(broken, "selD");
assert.equal(appended.length, 3);
assert.equal(appended[1].right?.selectionId, "selC");
assert.equal(appended[2].left.selectionId, "selD");

// Una derecha vacía se rellena y se abre el lienzo siguiente.
const filled = appendPhoto(afterRight, "selE");
assert.equal(filled.length, 4);
assert.equal(filled[2].right?.selectionId, "selE");
assert.equal(filled[3].left.selectionId, "selE");

// Solo se rellena la derecha del último lienzo si está vacía.
assert.equal(fillsLastRight([]), false);
assert.equal(fillsLastRight(afterRight), true);
assert.equal(fillsLastRight(broken), false);

// Reparto de mitades.
assert.equal(halfForCanvas(true, true), "left");
assert.equal(halfForCanvas(false, true), "right");
assert.equal(halfForCanvas(false, false), "left");
assert.equal(halfForCanvas(true, false), "left");

const crop = { x: 10, y: 20, w: 100, h: 125 };
assert.deepEqual(cropHalf(crop, "left"), { x: 10, y: 20, w: 50, h: 125 });
assert.deepEqual(cropHalf(crop, "right"), { x: 60, y: 20, w: 50, h: 125 });
assert.equal(cropHalf(crop, "left").x + cropHalf(crop, "left").w, crop.x + crop.w / 2);

// Un recorte de una sola mitad se muestra entero, sea cual sea su aparición.
const singleHalf = { x: 10, y: 20, w: 50, h: 125 };
assert.deepEqual(cropForCanvas(singleHalf, true, false, true), singleHalf);
assert.deepEqual(cropForCanvas(singleHalf, true, true, true), singleHalf);
assert.deepEqual(cropForCanvas(crop, false, true, true), cropHalf(crop, "left"));
assert.deepEqual(cropForCanvas(crop, false, false, true), cropHalf(crop, "right"));

// Encuadre inicial: la región mayor con la proporción pedida, centrada.
const wide = initialCrop(4000, 3000, 0.8);
assert.equal(wide.h, 3000);
assert.equal(wide.w, 2400);
assert.equal(wide.x, 800);
assert.equal(wide.y, 0);

const tall = initialCrop(3000, 4000, 1);
assert.equal(tall.w, 3000);
assert.equal(tall.h, 3000);
assert.equal(tall.x, 0);
assert.equal(tall.y, 500);

// El encuadre nunca deja huecos.
assert.deepEqual(clampCrop({ x: -50, y: -50, w: 100, h: 100 }, 1000, 1000), {
  x: 0,
  y: 0,
  w: 100,
  h: 100,
});
assert.deepEqual(clampCrop({ x: 950, y: 950, w: 100, h: 100 }, 1000, 1000), {
  x: 900,
  y: 900,
  w: 100,
  h: 100,
});

// Ancho de exportación: 2× como máximo, sin inventar detalle.
const sel = (id: string, w: number) => ({
  id,
  photoId: "p" + id,
  crop: { x: 0, y: 0, w, h: w * 1.25 },
  singleHalf: false,
});
const photos: Record<string, { id: string; url: string; thumbUrl: string; width: number; height: number }> = {
  pa: { id: "pa", url: "", thumbUrl: "", width: 4000, height: 5000 },
  pb: { id: "pb", url: "", thumbUrl: "", width: 1000, height: 1250 },
};
const selections = { a: sel("a", 4000), b: sel("b", 1000), big: sel("big", 6000) };
assert.equal(
  exportWidth({ id: "c", left: { id: "l", selectionId: "a" }, right: { id: "r", selectionId: "b" } }, selections, photos),
  1000,
);
assert.equal(
  exportWidth({ id: "c", left: { id: "l", selectionId: "big" }, right: null }, selections, photos),
  2160,
);
assert.equal(
  exportWidth({ id: "c", left: { id: "l", selectionId: "b" }, right: null }, selections, photos),
  1000,
);

// Un recorte de una sola mitad se dibuja entero en media página: aporta el doble
// de ancho al cálculo de la salida.
const single = { id: "single", photoId: "pa", crop: { x: 0, y: 0, w: 1000, h: 2500 }, singleHalf: true };
assert.equal(
  exportWidth({ id: "c", left: { id: "l", selectionId: "single" }, right: null }, { single }, photos),
  2000,
);
assert.equal(
  exportWidth(
    { id: "c", left: { id: "l", selectionId: "single" }, right: null },
    { single: { ...single, crop: { ...single.crop, w: 2000 } } },
    photos,
  ),
  2160,
);

// Stretch: parte de la mayor sección 4:5 centrada, también si la foto ya es 9:16.
const stretchCrop = initialCrop(1080, 1920, 0.8);
assert.deepEqual(stretchCrop, { x: 0, y: 285, w: 1080, h: 1350 });
assert.deepEqual(stretchSize(stretchCrop.w), { width: 1080, height: 1920 });

// El recorte 4:5 puede moverse por toda la altura de una foto 9:16.
assert.deepEqual(clampCrop({ x: 0, y: 0, w: 1080, h: 1350 }, 1080, 1920), {
  x: 0,
  y: 0,
  w: 1080,
  h: 1350,
});
assert.deepEqual(clampCrop({ x: 0, y: 570, w: 1080, h: 1350 }, 1080, 1920), {
  x: 0,
  y: 570,
  w: 1080,
  h: 1350,
});

// Stretch: ancho hasta 2160 y alto según el formato destino.
assert.deepEqual(stretchSize(1080), { width: 1080, height: 1920 });
assert.deepEqual(stretchSize(4000), { width: 2160, height: 3840 });
assert.deepEqual(stretchSize(500), { width: 500, height: 889 });
// 2:3 usa la misma sección 4:5 de origen y cambia solo la salida.
assert.deepEqual(stretchSize(1080, "2:3"), { width: 1080, height: 1620 });
assert.deepEqual(stretchSize(4000, "2:3"), { width: 2160, height: 3240 });
assert.deepEqual(stretchSize(500, "2:3"), { width: 500, height: 750 });

// Layout: cada franja es un tercio del alto del lienzo.
assert.equal(layoutBandRatio("9:16"), 1080 / 640);
assert.equal(layoutBandRatio("4:5"), 1080 / 450);

// Salida del Layout: ancho hasta 2160 sin superar el recorte más estrecho.
const band = (w: number) => ({ photo: photos.pa, crop: { x: 0, y: 0, w, h: w * 0.6 } });
assert.deepEqual(layoutSize([band(4000), band(1080), band(2000)], "9:16"), {
  width: 1080,
  height: 1920,
});
assert.deepEqual(layoutSize([band(4000), null, band(2000)], "4:5"), {
  width: 2000,
  height: 2500,
});
assert.deepEqual(layoutSize([band(4000), null, null], "9:16"), {
  width: 2160,
  height: 3840,
});
assert.deepEqual(layoutSize([null, null, null], "4:5"), { width: 2160, height: 2700 });

// Repetir copia la primera franja sin tocar las demás al editar después.
const firstBand = band(4000);
const repeated = repeatFirstBand([firstBand, null, null]);
assert.equal(repeated[0], firstBand);
assert.equal(repeated[1], firstBand);
assert.equal(repeated[2], firstBand);
const emptyLayout = [null, null, null];
assert.equal(repeatFirstBand(emptyLayout), emptyLayout);

// Variantes de dos franjas: horizontales y verticales.
assert.equal(layoutBandCount("3h"), 3);
assert.equal(layoutBandCount("2h"), 2);
assert.equal(layoutBandCount("2v"), 2);
assert.equal(layoutIsVertical("2v"), true);
assert.equal(layoutIsVertical("2h"), false);

// Cada franja mantiene la proporción de su mitad del lienzo.
assert.equal(layoutBandRatio("9:16", "2h"), 1080 / 960);
assert.equal(layoutBandRatio("4:5", "2h"), 1080 / 675);
assert.equal(layoutBandRatio("9:16", "2v"), 540 / 1920);
assert.equal(layoutBandRatio("4:5", "2v"), 540 / 1350);

// En vertical cada franja ocupa media anchura: el lienzo puede ser 2× el recorte.
assert.deepEqual(layoutSize([band(1080), band(1080)], "9:16", "2h"), {
  width: 1080,
  height: 1920,
});
assert.deepEqual(layoutSize([band(500), band(600)], "9:16", "2v"), {
  width: 1000,
  height: 1778,
});
assert.deepEqual(layoutSize([band(1500), band(1200)], "4:5", "2v"), {
  width: 2160,
  height: 2700,
});

// Repetir en dos franjas conserva solo esas dos.
assert.deepEqual(repeatFirstBand([firstBand, null]), [firstBand, firstBand]);

console.log("modelo ok");
