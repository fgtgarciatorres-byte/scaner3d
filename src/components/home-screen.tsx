import { Box, Camera } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { SavedScan } from "@/lib/scan/types";

const STEPS = [
  {
    title: "Fondo liso",
    body: "Pared, cartulina o cielo. Deja la mesa fuera del círculo.",
  },
  {
    title: "Objeto centrado",
    body: "El velo claro debe cubrir el objeto, no el fondo.",
  },
  {
    title: "Dieciséis ángulos",
    body: "Rodea despacio. Captura a mano o deja que dispare solo.",
  },
];

function formatWhen(timestamp: number): string {
  return new Intl.DateTimeFormat("es", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(timestamp);
}

export function HomeScreen({
  scans,
  cameraError,
  openingCamera,
  demoProgress,
  onScan,
  onDemo,
  onOpen,
  onDelete,
}: {
  scans: SavedScan[];
  cameraError: string | null;
  openingCamera: boolean;
  demoProgress: number | null;
  onScan: () => void;
  onDemo: () => void;
  onOpen: (scan: SavedScan) => void;
  onDelete: (id: string) => void;
}) {
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const busy = demoProgress !== null;
  const waiting = openingCamera || cameraError !== null;

  useEffect(() => {
    if (!waiting) return;
    noticeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [waiting, cameraError, openingCamera]);

  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col px-5 md:justify-center md:px-10">
      <div className="flex flex-1 flex-col gap-8 py-8 md:grid md:grid-cols-2 md:items-center md:gap-16 md:py-12">
        <div className="flex flex-col gap-6">
          <header className="top-safe">
            <p className="text-sm text-muted-foreground">Escáner 3D</p>
            <h1 className="mt-1 text-4xl font-medium tracking-tight md:text-5xl">Volum</h1>
          </header>
          <p className="max-w-prose text-base leading-relaxed text-muted-foreground">
            Rodea un objeto con el teléfono. Volum lee la silueta en cada ángulo y talla un modelo, sin subir
            fotos.
          </p>
          <ol className="flex flex-col gap-4">
            {STEPS.map((step, index) => (
              <li key={step.title} className="flex gap-4">
                <span className="w-6 shrink-0 pt-0.5 font-mono text-sm text-subtle tabular-nums">
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <p className="font-medium">{step.title}</p>
                  <p className="text-sm leading-relaxed text-muted-foreground">{step.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <p className="text-sm leading-relaxed text-subtle">
            Mejor con objetos macizos y contraste. No recupera huecos ocultos ni detalle fino como pelo o asas
            finas.
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <Button onClick={onScan} disabled={busy || openingCamera}>
            <Camera className="size-5" aria-hidden />
            {openingCamera ? "Abriendo cámara…" : "Escanear con la cámara"}
          </Button>
          {waiting ? (
            <div ref={noticeRef} className="flex flex-col gap-3" role="status" aria-live="polite">
              {openingCamera ? (
                <p className="text-sm leading-relaxed text-muted-foreground">
                  Esperando el permiso del navegador. Si no sale ningún aviso, ábrela en una pestaña.
                </p>
              ) : null}
              {cameraError ? <p className="text-sm leading-relaxed text-danger">{cameraError}</p> : null}
              <button
                type="button"
                className="press inline-flex h-12 items-center justify-center rounded-lg border border-border bg-card px-4 text-sm font-medium"
                onClick={() => window.open(window.location.href, "_blank", "noopener")}
              >
                Abrir en una pestaña
              </button>
            </div>
          ) : null}
          <Button variant="secondary" onClick={onDemo} disabled={busy || openingCamera}>
            <Box className="size-5" aria-hidden />
            {busy ? `Tallando ejemplo ${Math.round((demoProgress ?? 0) * 100)}%` : "Ver un ejemplo"}
          </Button>

          <section className="mt-2 rounded-3xl border border-border bg-card p-5">
            <h2 className="text-sm font-medium text-muted-foreground">En este dispositivo</h2>
            {scans.length === 0 ? (
              <p className="mt-3 text-sm leading-relaxed text-subtle">Todavía no hay escaneos guardados.</p>
            ) : (
              <ul className="mt-3 flex flex-col gap-2">
                {scans.map((scan) => (
                  <li key={scan.id} className="flex items-center gap-2 rounded-lg bg-background px-3 py-2">
                    <button type="button" className="min-h-11 flex-1 text-left" onClick={() => onOpen(scan)}>
                      <span className="block font-medium">{scan.name}</span>
                      <span className="text-sm text-muted-foreground tabular-nums">
                        {formatWhen(scan.createdAt)} · {scan.views} vistas
                      </span>
                    </button>
                    {confirmId === scan.id ? (
                      <button
                        type="button"
                        className="press min-h-11 px-2 text-sm text-danger"
                        onClick={() => {
                          setConfirmId(null);
                          onDelete(scan.id);
                        }}
                      >
                        Confirmar
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="press min-h-11 px-2 text-sm text-muted-foreground"
                        onClick={() => setConfirmId(scan.id)}
                      >
                        Eliminar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
