"use client";

import { useEffect, useRef, useState } from "react";
import { CropModal } from "@/components/crop-modal";
import { Dialog } from "@/components/dialog";
import { OptionCard, ScreenHeader, ScreenTitle } from "@/components/screen";
import {
  FORMATS,
  LAYOUT_FORMATS,
  LAYOUT_VARIANTS,
  initialCrop,
  layoutBandCount,
  layoutBandRatio,
  layoutIsVertical,
  repeatFirstBand,
  type Crop,
  type LayoutBands,
  type LayoutFormat,
  type LayoutVariant,
  type Photo,
} from "@/lib/model";
import { makePhoto } from "@/lib/photo";
import { saveLayout } from "@/lib/render";

export function Layout({
  format,
  onBack,
  onDirtyChange,
}: {
  format: LayoutFormat;
  onBack: () => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const [variant, setVariant] = useState<LayoutVariant>("3h");
  const [bands, setBands] = useState<LayoutBands>(() => [null, null, null]);
  const [cropping, setCropping] = useState<number | null>(null);
  const [pendingVariant, setPendingVariant] = useState<LayoutVariant | null>(null);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const target = useRef(0);
  const made = useRef(new Set<Photo>());
  const hasPhoto = bands.some((band) => band !== null);

  useEffect(() => {
    const photos = made.current;
    return () => photos.forEach(revoke);
  }, []);

  useEffect(() => {
    onDirtyChange(hasPhoto || busy);
  }, [busy, hasPhoto, onDirtyChange]);

  const count = layoutBandCount(variant);
  const vertical = layoutIsVertical(variant);
  const ratio = layoutBandRatio(format, variant);
  const ready = bands.length === count && bands.every((band) => band !== null);
  const locked = busy || saving;
  const editing = cropping !== null ? bands[cropping] ?? null : null;

  function chooseVariant(next: LayoutVariant) {
    if (locked || next === variant) return;
    if (hasPhoto) {
      setPendingVariant(next);
      return;
    }
    applyVariant(next);
  }

  function applyVariant(next: LayoutVariant | null) {
    if (!next) return;
    made.current.forEach(revoke);
    made.current.clear();
    setVariant(next);
    setBands(Array.from({ length: layoutBandCount(next) }, () => null));
    setPendingVariant(null);
  }

  function pick(index: number) {
    target.current = index;
    input.current?.click();
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const index = target.current;
    setBusy(true);
    try {
      const photo = await makePhoto(file);
      made.current.add(photo);
      const crop = initialCrop(photo.width, photo.height, ratio);
      setBands((prev) =>
        prev.map((band, i) => (i === index ? { photo, crop: { ...crop } } : band)),
      );
      setCropping(index);
    } catch {
      setNotice({
        title: "No se pudo leer la imagen",
        message: "La foto seleccionada no se pudo cargar.",
      });
    } finally {
      setBusy(false);
    }
  }

  function confirmCrop(index: number, crop: Crop) {
    setBands((prev) =>
      prev.map((band, i) => (i === index && band ? { ...band, crop } : band)),
    );
    setCropping(null);
  }

  async function save() {
    if (!ready) return;
    setSaving(true);
    try {
      await saveLayout({ format, variant, bands });
    } catch {
      setNotice({
        title: "No se pudo guardar",
        message: `No se pudo generar el JPEG ${format}. Inténtalo de nuevo.`,
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col bg-zinc-100 text-zinc-900">
      <ScreenHeader title="Layout" badge={format} onBack={onBack} backDisabled={locked} />

      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-32 pt-5">
        <div className="mb-4 grid w-full max-w-xs grid-cols-3 gap-1 rounded-2xl bg-white p-1 shadow-sm ring-1 ring-black/10">
          {LAYOUT_VARIANTS.map((item) => {
            const active = item.id === variant;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => chooseVariant(item.id)}
                disabled={locked}
                aria-pressed={active}
                aria-label={item.label}
                className={`flex items-center justify-center rounded-xl py-2 disabled:opacity-60 ${
                  active ? "bg-zinc-900 text-white" : "text-zinc-600"
                }`}
              >
                <VariantIcon variant={item.id} active={active} />
              </button>
            );
          })}
        </div>

        <div
          className={`flex overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-black/10 ${
            vertical ? "flex-row" : "flex-col"
          }`}
          style={{
            width: "min(72vw, 320px)",
            aspectRatio: `${FORMATS[format].w} / ${FORMATS[format].h}`,
          }}
        >
          {bands.map((band, index) => (
            <div
              key={index}
              className="relative min-h-0 min-w-0 flex-1 overflow-hidden bg-zinc-100"
            >
              {band ? (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={band.photo.thumbUrl}
                    alt={`Franja ${index + 1}`}
                    className="pointer-events-none absolute select-none"
                    style={{
                      maxWidth: "none",
                      width: `${(band.photo.width / band.crop.w) * 100}%`,
                      height: `${(band.photo.height / band.crop.h) * 100}%`,
                      left: `${(-band.crop.x / band.crop.w) * 100}%`,
                      top: `${(-band.crop.y / band.crop.h) * 100}%`,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => pick(index)}
                    disabled={locked}
                    aria-label={`Cambiar foto de la franja ${index + 1}`}
                    className="absolute inset-0"
                  />
                  <button
                    type="button"
                    onClick={() => setCropping(index)}
                    disabled={locked}
                    className="absolute bottom-1.5 right-1.5 z-10 rounded-full bg-white/90 px-2.5 py-1 text-[11px] font-medium text-zinc-900 shadow ring-1 ring-black/10 disabled:opacity-50"
                  >
                    Ajustar
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => pick(index)}
                  disabled={locked}
                  aria-label={`Elegir foto para la franja ${index + 1}`}
                  className="flex h-full w-full items-center justify-center disabled:opacity-50"
                >
                  <span
                    aria-hidden="true"
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-xl leading-none text-zinc-500 shadow-sm ring-1 ring-black/10"
                  >
                    +
                  </span>
                </button>
              )}
            </div>
          ))}
        </div>
      </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-black/5 bg-white/90 backdrop-blur">
        <div className="mx-auto w-full max-w-md px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setBands((prev) => repeatFirstBand(prev))}
              disabled={!bands[0] || locked}
              className="flex h-12 flex-1 items-center justify-center rounded-full bg-white text-sm font-semibold text-zinc-900 ring-1 ring-black/10 disabled:opacity-40"
            >
              repertir
            </button>
            <button
              type="button"
              onClick={save}
              disabled={!ready || locked}
              className="flex h-12 flex-[1.4] items-center justify-center rounded-full bg-zinc-900 text-sm font-semibold text-white disabled:opacity-50"
            >
              {saving ? "saving…" : `save`}
            </button>
          </div>
          <input
            ref={input}
            type="file"
            accept="image/*"
            className="sr-only"
            disabled={locked}
            onChange={onFile}
          />
        </div>
      </div>

      {editing && cropping !== null && (
        <CropModal
          key={`${cropping}-${editing.photo.id}`}
          photo={editing.photo}
          ratio={ratio}
          startCrop={editing.crop}
          showSplit={false}
          title={`Ajusta la franja ${cropping + 1}`}
          onCancel={() => setCropping(null)}
          onConfirm={(crop) => confirmCrop(cropping, crop)}
        />
      )}

      {pendingVariant && (
        <Dialog
          title="Cambiar composición"
          message="Se perderá la composición actual."
          onDismiss={() => setPendingVariant(null)}
          actions={[
            { label: "Cancelar", onClick: () => setPendingVariant(null) },
            { label: "Cambiar", primary: true, onClick: () => applyVariant(pendingVariant) },
          ]}
        />
      )}

      {notice && (
        <Dialog
          title={notice.title}
          message={notice.message}
          onDismiss={() => setNotice(null)}
          actions={[{ label: "Entendido", primary: true, onClick: () => setNotice(null) }]}
        />
      )}
    </div>
  );
}

function VariantIcon({ variant, active }: { variant: LayoutVariant; active: boolean }) {
  const frame = active ? "border-white/70" : "border-zinc-400";
  const band = active ? "bg-white/80" : "bg-zinc-400";
  if (variant === "2v") {
    return (
      <span className={`flex h-6 w-6 gap-[2px] rounded-[3px] border p-[2px] ${frame}`}>
        <span className={`flex-1 rounded-[1px] ${band}`} />
        <span className={`flex-1 rounded-[1px] ${band}`} />
      </span>
    );
  }
  const rows = variant === "3h" ? 3 : 2;
  return (
    <span className={`flex h-6 w-6 flex-col gap-[2px] rounded-[3px] border p-[2px] ${frame}`}>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className={`flex-1 rounded-[1px] ${band}`} />
      ))}
    </span>
  );
}

export function LayoutFormatPicker({
  onPick,
  onBack,
}: {
  onPick: (format: LayoutFormat) => void;
  onBack: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-zinc-100 text-zinc-900">
      <ScreenHeader title="Layout" onBack={onBack} />
      <main className="mx-auto w-full max-w-md flex-1 px-5 pb-10 pt-8">
        <ScreenTitle>size</ScreenTitle>

        <div className="mt-6 space-y-3">
          {LAYOUT_FORMATS.map((key) => {
            const { w, h, label } = FORMATS[key];
            return (
              <OptionCard
                key={key}
                title={label}
                onClick={() => onPick(key)}
                visual={
                  <span
                    className="rounded-sm bg-zinc-400"
                    style={{ width: 40 * (w / h), height: 40 }}
                  />
                }
              />
            );
          })}
        </div>
      </main>
    </div>
  );
}

function revoke(photo: Photo) {
  URL.revokeObjectURL(photo.url);
  if (photo.thumbUrl !== photo.url) URL.revokeObjectURL(photo.thumbUrl);
}
