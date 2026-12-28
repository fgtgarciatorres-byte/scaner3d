import { Download } from "lucide-react";
import { useState } from "react";
import { ModelViewer, type ViewMode } from "@/components/model-viewer";
import { Button } from "@/components/ui/button";
import { downloadPly, safeFileName } from "@/lib/scan/ply";
import type { MeshData } from "@/lib/scan/types";
import { faceCountOf } from "@/lib/scan/types";

const MODES: { id: ViewMode; label: string }[] = [
  { id: "solid", label: "Sólido" },
  { id: "points", label: "Puntos" },
  { id: "wire", label: "Alambre" },
];

export function ReviewScreen({
  mesh,
  views,
  occupiedRatio,
  initialName,
  saved,
  onBack,
  onSave,
}: {
  mesh: MeshData;
  views: number;
  occupiedRatio: number;
  initialName: string;
  saved: boolean;
  onBack: () => void;
  onSave: (name: string) => Promise<void>;
}) {
  const [mode, setMode] = useState<ViewMode>("solid");
  const [name, setName] = useState(initialName);
  const [saving, setSaving] = useState(false);
  const [didSave, setDidSave] = useState(saved);
  const faces = faceCountOf(mesh);

  return (
    <div className="scan-lock mx-auto flex h-dvh w-full max-w-3xl flex-col">
      <header className="top-safe flex items-center justify-between gap-3 px-5 pb-3">
        <button type="button" className="press min-h-11 shrink-0 text-sm text-muted-foreground" onClick={onBack}>
          Inicio
        </button>
        <input
          value={name}
          onChange={(event) => {
            setName(event.target.value);
            setDidSave(false);
          }}
          aria-label="Nombre del escaneo"
          maxLength={48}
          className="h-11 min-w-0 flex-1 rounded-lg border border-border bg-card px-3 text-center font-medium outline-none"
        />
        <span className="w-12 shrink-0" />
      </header>

      {occupiedRatio > 0.38 ? (
        <p className="mx-5 mb-3 rounded-lg border border-border bg-card px-3 py-2 text-sm leading-relaxed text-muted-foreground">
          El volumen sigue muy lleno. Un fondo más liso y menos sensibilidad recortan mejor la forma.
        </p>
      ) : null}

      <div className="viewer-stage relative min-h-0 flex-1">
        <ModelViewer mesh={mesh} mode={mode} className="absolute inset-0" />
      </div>

      <div className="dock flex flex-col gap-4 px-5 pt-4">
        <p className="text-center text-sm text-muted-foreground">Arrastra para girar. Pellizca para acercar.</p>
        <div className="grid grid-cols-3 gap-2 rounded-xl bg-card p-1" role="tablist" aria-label="Modo de vista">
          {MODES.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={mode === item.id}
              className={`press h-11 rounded-lg text-sm font-medium ${mode === item.id ? "bg-accent text-accent-foreground" : "text-muted-foreground"}`}
              onClick={() => setMode(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <p className="text-center font-mono text-xs text-subtle tabular-nums">
          {views} vistas · {faces.toLocaleString("es")} caras
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            size="md"
            disabled={saving || didSave || name.trim().length === 0}
            onClick={() => {
              setSaving(true);
              void onSave(name.trim())
                .then(() => setDidSave(true))
                .finally(() => setSaving(false));
            }}
          >
            {didSave ? "Guardado" : saving ? "Guardando" : "Guardar"}
          </Button>
          <Button
            size="md"
            onClick={() => downloadPly(mesh, safeFileName(name))}
          >
            <Download className="size-4" aria-hidden />
            PLY
          </Button>
        </div>
      </div>
    </div>
  );
}
