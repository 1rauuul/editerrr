"use client";

import { OptionCard, ScreenTitle } from "@/components/screen";

type Mode = "slides" | "stretch" | "layout";

export function ModePicker({ onPick }: { onPick: (mode: Mode) => void }) {
  return (
    <div className="flex min-h-dvh flex-col justify-center bg-zinc-100 px-5 py-10 text-zinc-900">
      <div className="mx-auto w-full max-w-md">
        <ScreenTitle>edtr</ScreenTitle>

        <div className="mt-6 space-y-3">
          <OptionCard
            title="Slides"
            onClick={() => onPick("slides")}
            visual={
              <span className="flex h-10 w-8 overflow-hidden rounded-sm">
                <span className="h-full w-1/2 bg-zinc-400" />
                <span className="h-full w-1/2 bg-zinc-300" />
              </span>
            }
          />

          <OptionCard
            title="Stretch"
            onClick={() => onPick("stretch")}
            visual={<span className="h-10 w-6 rounded-sm bg-zinc-400" />}
          />

          <OptionCard
            title="Layout"
            onClick={() => onPick("layout")}
            visual={
              <span className="flex h-10 w-8 flex-col gap-[2px] overflow-hidden rounded-sm">
                <span className="flex-1 bg-zinc-400" />
                <span className="flex-1 bg-zinc-300" />
                <span className="flex-1 bg-zinc-400" />
              </span>
            }
          />
        </div>
      </div>
    </div>
  );
}
