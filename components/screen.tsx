"use client";

import type { ReactNode } from "react";

export function BackButton({
  onClick,
  disabled,
}: {
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="Volver al inicio"
      className="-ml-2 flex h-10 items-center justify-self-start rounded-full pl-2 pr-2 text-sm text-zinc-600 disabled:opacity-40"
    >
      <span aria-hidden="true" className="mr-0.5 text-lg leading-none">
        ‹
      </span>
      Inicio
    </button>
  );
}

export function ScreenHeader({
  title,
  badge,
  action,
  onBack,
  backDisabled,
}: {
  title: string;
  badge?: string;
  action?: ReactNode;
  onBack: () => void;
  backDisabled?: boolean;
}) {
  return (
    <header className="sticky top-0 z-20 border-b border-black/5 bg-zinc-100/90 backdrop-blur">
      <div className="mx-auto grid w-full max-w-md grid-cols-[1fr_auto_1fr] items-center gap-2 px-4 py-2">
        <BackButton onClick={onBack} disabled={backDisabled} />
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold tracking-tight">{title}</span>
          {badge && (
            <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-xs font-medium text-white">
              {badge}
            </span>
          )}
        </div>
        <div className="flex justify-end">{action}</div>
      </div>
    </header>
  );
}

export function ScreenTitle({ children }: { children: ReactNode }) {
  return <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>;
}

export function OptionCard({
  title,
  visual,
  onClick,
}: {
  title: string;
  visual: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-4 rounded-2xl bg-white p-4 text-left shadow-sm ring-1 ring-black/5 active:scale-[0.99]"
    >
      <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-zinc-100">
        {visual}
      </span>
      <span className="text-base font-semibold">{title}</span>
    </button>
  );
}
