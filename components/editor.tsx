"use client";

import { useEffect, useRef, useState } from "react";
import { CanvasCard } from "@/components/canvas-card";
import { CropModal } from "@/components/crop-modal";
import { Dialog } from "@/components/dialog";
import { Layout } from "@/components/layout";
import { ModePicker } from "@/components/mode-picker";
import { OptionCard, ScreenHeader, ScreenTitle } from "@/components/screen";
import { Stretch } from "@/components/stretch";
import { FORMATS, MAX_CANVASES, fillsLastRight, ratioOf, type Format, type Photo } from "@/lib/model";
import { makePhoto } from "@/lib/photo";
import { useEditor } from "@/lib/store";

type Mode = "home" | "slides" | "stretch" | "layout";

const SCREEN_KEY = "edtrScreen";

export default function Editor() {
  const format = useEditor((s) => s.format);
  const chooseFormat = useEditor((s) => s.chooseFormat);
  const canvases = useEditor((s) => s.canvases);
  const addPhoto = useEditor((s) => s.addPhoto);
  const reset = useEditor((s) => s.reset);
  const [mode, setMode] = useState<Mode>("home");
  const [queue, setQueue] = useState<Photo[]>([]);
  const [busy, setBusy] = useState(false);
  const [slide, setSlide] = useState(0);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pendingLeave, setPendingLeave] = useState(false);
  const [featureDirty, setFeatureDirty] = useState(false);
  const [notice, setNotice] = useState<{ title: string; message: string } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const previousCount = useRef(0);
  const modeRef = useRef<Mode>("home");
  const dirtyRef = useRef(false);
  const leavingRef = useRef(false);
  const sessionRef = useRef(0);

  const dirty =
    mode === "slides" ? canvases.length > 0 || queue.length > 0 || busy : featureDirty;

  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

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

  // Cada pantalla ocupa una entrada del historial: el gesto de regresar vuelve
  // a Inicio en lugar de cerrar la app, y avisa si hay trabajo sin guardar.
  useEffect(() => {
    history.replaceState({ ...(history.state ?? {}), [SCREEN_KEY]: "home" }, "");

    const onPopState = () => {
      if (leavingRef.current) {
        leavingRef.current = false;
        return;
      }
      const current = modeRef.current;
      if (current === "home") return;
      if (!dirtyRef.current) {
        setMode("home");
        return;
      }
      history.pushState({ ...(history.state ?? {}), [SCREEN_KEY]: current }, "");
      setPendingLeave(true);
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

  function openMode(next: Mode) {
    if (next === "home") {
      requestHome();
      return;
    }
    sessionRef.current += 1;
    history.pushState({ ...(history.state ?? {}), [SCREEN_KEY]: next }, "");
    setPendingLeave(false);
    setFeatureDirty(false);
    setMode(next);
  }

  function exitToHome(discard: boolean) {
    sessionRef.current += 1;
    setPendingLeave(false);
    setFeatureDirty(false);
    if (discard) {
      clearQueue();
      if (mode === "slides") reset();
    }
    setMode("home");
    if (history.state?.[SCREEN_KEY] === mode) {
      leavingRef.current = true;
      history.back();
    }
  }

  function requestHome() {
    if (mode === "home") return;
    if (dirtyRef.current) {
      setPendingLeave(true);
      return;
    }
    exitToHome(false);
  }

  const leaveDialog = pendingLeave ? (
    <Dialog
      title="Volver al inicio"
      message="Se perderá lo que llevas hecho."
      onDismiss={() => setPendingLeave(false)}
      actions={[
        { label: "Cancelar", onClick: () => setPendingLeave(false) },
        { label: "Salir", danger: true, onClick: () => exitToHome(true) },
      ]}
    />
  ) : null;

  if (mode === "home") return <ModePicker onPick={openMode} />;
  if (mode === "stretch")
    return (
      <>
        <Stretch onHome={requestHome} onDirtyChange={setFeatureDirty} />
        {leaveDialog}
      </>
    );
  if (mode === "layout")
    return (
      <>
        <Layout onHome={requestHome} onDirtyChange={setFeatureDirty} />
        {leaveDialog}
      </>
    );
  if (!format)
    return (
      <>
        <FormatPicker onPick={chooseFormat} onBack={requestHome} />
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

  function clearQueue() {
    queue.forEach(revoke);
    setQueue([]);
  }

  function newProject() {
    if (canvases.length) {
      setConfirmReset(true);
      return;
    }
    sessionRef.current += 1;
    clearQueue();
    reset();
  }

  return (
    <>
      <div className="flex min-h-dvh flex-col bg-zinc-100 text-zinc-900">
        <ScreenHeader
          title="Slides"
          badge={format}
          onBack={requestHome}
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
              {busy ? "Procesando…" : "Agregar foto"}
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
                sessionRef.current += 1;
                setConfirmReset(false);
                clearQueue();
                reset();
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
        <ScreenTitle>Elige el formato</ScreenTitle>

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
