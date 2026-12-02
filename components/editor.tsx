"use client";

import { useEffect, useRef, useState } from "react";
import { CanvasCard } from "@/components/canvas-card";
import { CropModal } from "@/components/crop-modal";
import { Dialog } from "@/components/dialog";
import { Layout, LayoutFormatPicker } from "@/components/layout";
import { ModePicker } from "@/components/mode-picker";
import { OptionCard, ScreenHeader, ScreenTitle } from "@/components/screen";
import { Stretch } from "@/components/stretch";
import {
  FORMATS,
  MAX_CANVASES,
  fillsLastRight,
  ratioOf,
  type Format,
  type LayoutFormat,
  type Photo,
} from "@/lib/model";
import { makePhoto } from "@/lib/photo";
import { useEditor } from "@/lib/store";

type Step =
  | "home"
  | "slides-format"
  | "slides-editor"
  | "stretch"
  | "layout-format"
  | "layout-editor";
type Feature = "slides" | "stretch" | "layout";

const SCREEN_KEY = "edtrScreen";

function previousStep(step: Step): Step {
  if (step === "slides-editor") return "slides-format";
  if (step === "layout-editor") return "layout-format";
  return "home";
}

export default function Editor() {
  const format = useEditor((s) => s.format);
  const chooseFormat = useEditor((s) => s.chooseFormat);
  const canvases = useEditor((s) => s.canvases);
  const addPhoto = useEditor((s) => s.addPhoto);
  const reset = useEditor((s) => s.reset);
  const [step, setStep] = useState<Step>("home");
  const [layoutFormat, setLayoutFormat] = useState<LayoutFormat | null>(null);
  const [queue, setQueue] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [slide, setSlide] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingTarget, setPendingTarget] = useState<Step | null>(null);
  const [featureDirty, setFeatureDirty] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const previousCount = useRef(0);
  const stepRef = useRef<Step>("home");
  const dirtyRef = useRef(false);
  const leavingRef = useRef(false);
  const sessionRef = useRef(0);
  const applyBackRef = useRef<(target: Step) => void>(() => {});

  const dirty =
    step === "slides-editor"
      ? canvases.length > 0 || queue.length > 0 || busy
      : step === "stretch" || step === "layout-editor"
        ? featureDirty
        : false;

  useEffect(() => {
    dirtyRef.current = dirty;
  }, [dirty]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  // Cada pantalla ocupa una entrada del historial: el gesto de regresar sube un
  // nivel (editor → formato → inicio) y avisa si hay trabajo sin guardar.
  useEffect(() => {
    history.replaceState({ ...(history.state ?? {}), [SCREEN_KEY]: "home" }, "");

    const onPopState = () => {
      if (leavingRef.current) {
        leavingRef.current = false;
        return;
      }
      const current = stepRef.current;
      if (current === "home") return;
      const target = previousStep(current);
      if (!dirtyRef.current) {
        applyBackRef.current(target);
        return;
      }
      history.pushState({ ...(history.state ?? {}), [SCREEN_KEY]: current }, "");
      setPendingTarget(target);
    };

    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  // Al agregar una foto, la vista salta al lienzo nuevo.
  useEffect(() => {
    const el = scroller.current;
    if (el && canvases.length > previousCount.current && canvases.length > 0) {
      el.scrollTo({ left: el.clientWidth * (canvases.length - 1), behavior: "smooth" });
    }
    previousCount.current = canvases.length;
  }, [canvases.length]);

  function changeStep(next: Step) {
    stepRef.current = next;
    setStep(next);
  }

  function openMode(next: Feature) {
    sessionRef.current += 1;
    if (next === "slides") reset();
    if (next === "layout") setLayoutFormat(null);
    setFeatureDirty(false);
    setPendingTarget(null);
    const target: Step =
      next === "slides" ? "slides-format" : next === "stretch" ? "stretch" : "layout-format";
    history.pushState({ ...(history.state ?? {}), [SCREEN_KEY]: target }, "");
    changeStep(target);
  }

  function goStep(next: Step) {
    history.pushState({ ...(history.state ?? {}), [SCREEN_KEY]: next }, "");
    setFeatureDirty(false);
    changeStep(next);
  }

  function chooseSlidesFormat(next: Format) {
    chooseFormat(next);
    goStep("slides-editor");
  }

  function chooseLayoutFormat(next: LayoutFormat) {
    setLayoutFormat(next);
    goStep("layout-editor");
  }

  function clearQueue() {
    setQueue((current) => {
      current.forEach(revoke);
      return [];
    });
  }

  function applyBackTarget(target: Step) {
    sessionRef.current += 1;
    if (target === "slides-format") {
      clearQueue();
      reset();
    }
    if (target === "layout-format") setLayoutFormat(null);
    setFeatureDirty(false);
    changeStep(target);
  }

  useEffect(() => {
    applyBackRef.current = applyBackTarget;
  });

  function commitBack(target: Step | null) {
    if (!target) return;
    setPendingTarget(null);
    applyBackTarget(target);
    if (history.state?.[SCREEN_KEY] === step) {
      leavingRef.current = true;
      history.back();
    } else {
      history.replaceState({ ...(history.state ?? {}), [SCREEN_KEY]: target }, "");
    }
  }

  function requestBack() {
    if (step === "home") return;
    const target = previousStep(step);
    if (dirtyRef.current) {
      setPendingTarget(target);
      return;
    }
    commitBack(target);
  }

  const pendingToFormat =
    pendingTarget === "slides-format" || pendingTarget === "layout-format";

  const leaveDialog = pendingTarget ? (
    <Dialog
      title={pendingToFormat ? "Volver al formato" : "Volver al inicio"}
      message={
        pendingToFormat ? "Se perderá la composición actual." : "Se perderá lo que llevas hecho."
      }
      onDismiss={() => setPendingTarget(null)}
      actions={[
        { label: "Cancelar", onClick: () => setPendingTarget(null) },
        { label: "Volver", primary: true, onClick: () => commitBack(pendingTarget) },
      ]}
    />
  ) : null;

  if (step === "home") return <ModePicker onPick={openMode} />;
  if (step === "stretch")
    return (
      <>
        <Stretch onBack={requestBack} onDirtyChange={setFeatureDirty} />
        {leaveDialog}
      </>
    );
  if (step === "layout-format")
    return (
      <>
        <LayoutFormatPicker onPick={chooseLayoutFormat} onBack={requestBack} />
        {leaveDialog}
      </>
    );
  if (step === "layout-editor") {
    if (layoutFormat)
      return (
        <>
          <Layout
            format={layoutFormat}
            onBack={requestBack}
            onDirtyChange={setFeatureDirty}
          />
          {leaveDialog}
        </>
      );
    return <LayoutFormatPicker onPick={chooseLayoutFormat} onBack={requestBack} />;
  }
  if (step === "slides-format" || !format)
    return (
      <>
        <FormatPicker onPick={chooseSlidesFormat} onBack={requestBack} />
        {leaveDialog}
      </>
    );

  const capacity = MAX_CANVASES - canvases.length;
  const ratio = ratioOf(format);
  const current = Math.min(slide, canvases.length - 1);
  // Sin hueco en la derecha del último lienzo, la foto se recorta como una sola mitad.
  const singleHalf = !fillsLastRight(canvases);

  function onScroll() {
    const el = scroller.current;
    if (!el) return;
    setSlide(Math.round(el.scrollLeft / el.clientWidth));
  }

  function goTo(index: number) {
    const el = scroller.current;
    if (!el) return;
    el.scrollTo({
      left: el.clientWidth * Math.max(0, Math.min(canvases.length - 1, index)),
      behavior: "smooth",
    });
  }

  async function onFiles(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (!files.length) return;

    const take = files.slice(0, capacity);
    if (take.length < files.length) {
      setNotice({
        title: "Límite de lienzos",
        message: `Solo caben ${capacity} foto(s) más: el máximo es ${MAX_CANVASES} lienzos.`,
      });
    }
    if (!take.length) return;

    const session = sessionRef.current;
    setBusy(true);
    try {
      const made: Photo[] = [];
      for (const file of take) made.push(await makePhoto(file));
      if (session !== sessionRef.current) {
        made.forEach(revoke);
        return;
      }
      setQueue((q) => [...q, ...made]);
    } catch {
      setNotice({
        title: "No se pudo leer la imagen",
        message: "Alguna de las fotos seleccionadas no se pudo cargar.",
      });
    } finally {
      setBusy(false);
    }
  }

  function newProject() {
    if (canvases.length) {
      setConfirmReset(true);
      return;
    }
    commitBack("slides-format");
  }

  return (
    <>
      <div className="flex min-h-dvh flex-col bg-zinc-100 text-zinc-900">
        <ScreenHeader
          title="Slides"
          badge={format}
          onBack={requestBack}
          action={
            <button
              type="button"
              onClick={newProject}
              className="-mr-2 flex h-10 items-center rounded-full px-2 text-sm text-zinc-600"
            >
              Nuevo
            </button>
          }
        />

        <main className="flex-1 pb-32 pt-5">
          {canvases.length > 0 && (
            <>
              <div
                ref={scroller}
                onScroll={onScroll}
                className="mx-auto flex w-full max-w-md snap-x snap-mandatory overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              >
                {canvases.map((canvas, index) => (
                  <div key={canvas.id} data-slide={index} className="w-full shrink-0 snap-center px-4">
                    <CanvasCard canvas={canvas} index={index} active={index === current} />
                  </div>
                ))}
              </div>
              <div className="mx-auto mt-4 flex w-full max-w-md items-center justify-center gap-6">
                <button
                  type="button"
                  onClick={() => goTo(current - 1)}
                  disabled={current <= 0}
                  aria-label="Lienzo anterior"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg text-zinc-700 shadow-sm ring-1 ring-black/10 disabled:opacity-30"
                >
                  ‹
                </button>
                <span className="text-xs tabular-nums text-zinc-500">
                  {current + 1} / {canvases.length}
                </span>
                <button
                  type="button"
                  onClick={() => goTo(current + 1)}
                  disabled={current >= canvases.length - 1}
                  aria-label="Lienzo siguiente"
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-lg text-zinc-700 shadow-sm ring-1 ring-black/10 disabled:opacity-30"
                >
                  ›
                </button>
              </div>
            </>
          )}
        </main>

      <div className="fixed inset-x-0 bottom-0 border-t border-black/5 bg-white/90 backdrop-blur">
        <div className="mx-auto w-full max-w-md px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
          {capacity > 0 ? (
            <label
              className={`flex h-12 items-center justify-center rounded-full text-sm font-semibold ${
                busy ? "bg-zinc-300 text-zinc-600" : "bg-zinc-900 text-white"
              }`}
            >
              {busy ? "…" : "add"}
              <input
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={busy}
                onChange={onFiles}
              />
            </label>
          ) : (
            <p className="py-3 text-center text-sm text-zinc-500">
              Límite alcanzado: {MAX_CANVASES} lienzos.
            </p>
          )}
        </div>
      </div>

      {queue[0] && (
        <CropModal
          key={queue[0].id}
          photo={queue[0]}
          ratio={singleHalf ? ratio / 2 : ratio}
          showSplit={!singleHalf}
          onCancel={() => setQueue((q) => q.slice(1))}
          onConfirm={(crop) => {
            addPhoto(queue[0], crop, singleHalf);
            setQueue((q) => q.slice(1));
          }}
        />
      )}

      {confirmReset && (
        <Dialog
          title="Nuevo proyecto"
          message="Se descartará el proyecto actual y las fotos cargadas. Esta acción no se puede deshacer."
          onDismiss={() => setConfirmReset(false)}
          actions={[
            { label: "Cancelar", onClick: () => setConfirmReset(false) },
            {
              label: "Descartar",
              danger: true,
              onClick: () => {
                setConfirmReset(false);
                commitBack("slides-format");
              },
            },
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
      {leaveDialog}
    </>
  );
}

function FormatPicker({
  onPick,
  onBack,
}: {
  onPick: (format: Format) => void;
  onBack: () => void;
}) {
  return (
    <div className="flex min-h-dvh flex-col bg-zinc-100 text-zinc-900">
      <ScreenHeader title="Slides" onBack={onBack} />
      <main className="mx-auto w-full max-w-md flex-1 px-5 pb-10 pt-8">
        <ScreenTitle>size</ScreenTitle>

        <div className="mt-6 space-y-3">
          {(Object.keys(FORMATS) as Format[]).map((key) => {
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
