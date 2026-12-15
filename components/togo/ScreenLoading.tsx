import type { ReactNode } from "react";
import { PhoneFrame } from "@/components/togo/Entrenamiento";

/**
 * What a phone screen shows while it loads its data: the app background, a small spinner and (when given) the tab
 * bar, so moving between screens never flashes an empty white page.
 */
export function ScreenLoading({ nav }: { nav?: ReactNode }) {
  return (
    <PhoneFrame>
      <div className="flex flex-1 items-center justify-center" role="status" aria-label="Cargando">
        <span className="togo-spinner" />
      </div>
      {nav ?? null}
    </PhoneFrame>
  );
}
