import { useEffect, useRef, useState } from "react";
import { ModelViewer } from "@/components/model-viewer";
import { Button } from "@/components/ui/button";
import {
  BG_RADIUS,
  DEFAULT_PITCH,
  MIN_VIEWS,
  PROC,
  RETICLE_RADIUS,
  STATIONS,
  STEP,
} from "@/lib/scan/constants";
import { estimateFlow } from "@/lib/scan/flow";
import { pitchFromBeta } from "@/lib/scan/orient";
import { segmentFrame } from "@/lib/scan/segment";
import type { MeshData, ScanPayload } from "@/lib/scan/types";
import { carveView, createVolume, extractMesh, occupiedRatio } from "@/lib/scan/volume";

type Engine = {
  volume: ReturnType<typeof createVolume>;
  views: number;
  yaw: number;
  pitch: number;
  heading0: number | null;
  lastHeading: number | null;
  hasCompass: boolean;
  settled: number;
  lastCaptureAt: number;
  fill: number;
  busyness: number;
  reject: string | null;
};

export function ScanScreen({ stream, onCancel, onComplete }: { stream: MediaStream; onCancel: () => void; onComplete: (payload: ScanPayload) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<Engine>({
    volume: createVolume(),
    views: 0,
    yaw: 0,
    pitch: DEFAULT_PITCH,
    heading0: null,
    lastHeading: null,
    hasCompass: false,
    settled: 0,
    lastCaptureAt: 0,
    fill: 0,
    busyness: 0,
    reject: null,
  });
  const maskRef = useRef(new Uint8Array(PROC * PROC));
  const rgbRef = useRef(new Uint8Array(PROC * PROC * 3));
  const prevRef = useRef<Uint8ClampedArray | null>(null);
  const grayA = useRef(new Uint8Array(PROC * PROC));
  const grayB = useRef(new Uint8Array(PROC * PROC));
  const sensitivityRef = useRef(1);
  const autoRef = useRef(true);
  const captureRef = useRef<() => void>(() => {});

  const [views, setViews] = useState(0);
  const [mesh, setMesh] = useState<MeshData | null>(null);
  const [status, setStatus] = useState("Encuadra el objeto y captura la primera vista.");
  const [sensitivity, setSensitivity] = useState(1);
  const [auto, setAuto] = useState(true);
  const [ratio, setRatio] = useState(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    sensitivityRef.current = sensitivity;
  }, [sensitivity]);
  useEffect(() => {
    autoRef.current = auto;
  }, [auto]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    video.defaultMuted = true;
    video.playsInline = true;
    video.setAttribute("playsinline", "");
    video.srcObject = stream;
    const start = () => {
      void video.play().catch(() => {});
    };
    video.addEventListener("loadedmetadata", start);
    start();
    return () => {
      video.removeEventListener("loadedmetadata", start);
      video.pause();
      video.srcObject = null;
      stream.getTracks().forEach((track) => track.stop());
    };
  }, [stream]);

  useEffect(() => {
    const onOrient = (event: DeviceOrientationEvent) => {
      const engine = engineRef.current;
      const extra = event as DeviceOrientationEvent & { webkitCompassHeading?: number };
      const heading = extra.webkitCompassHeading ?? event.alpha;
      if (typeof heading === "number" && !Number.isNaN(heading)) engine.lastHeading = heading;
      if (typeof event.beta === "number") engine.pitch = pitchFromBeta(event.beta);
      if (engine.heading0 != null && engine.lastHeading != null) {
        let delta = engine.lastHeading - engine.heading0;
        delta = ((delta + 540) % 360) - 180;
        engine.yaw = (-delta * Math.PI) / 180;
        engine.hasCompass = true;
      }
    };
    window.addEventListener("deviceorientation", onOrient);
    return () => window.removeEventListener("deviceorientation", onOrient);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Space" && event.code !== "Enter") return;
      if (event.target instanceof HTMLInputElement) return;
      event.preventDefault();
      captureRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const scratch = document.createElement("canvas");
    scratch.width = PROC;
    scratch.height = PROC;
    const ctx = scratch.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    let raf = 0;
    let stopped = false;
    let lastHud = 0;

    const describe = (engine: Engine) => {
      if (engine.reject) return engine.reject;
      if (engine.fill < 0.04) return "No veo un objeto dentro del círculo.";
      if (engine.fill > 0.9) return "El círculo está casi lleno. Baja la sensibilidad.";
      if (engine.busyness > 0.72) return "El fondo no es uniforme. Prueba una pared lisa.";
      if (engine.views === 0) return "Cuando se vea el objeto, captura la primera vista.";
      if (engine.views >= STATIONS) return "Vuelta completa.";
      if (autoRef.current) return "Muévete a la derecha. También puedes capturar a mano.";
      return "Muévete un paso y captura la siguiente vista.";
    };

    const publish = (engine: Engine, nextMesh: MeshData | null) => {
      setViews(engine.views);
      setRatio(occupiedRatio(engine.volume));
      setStatus(describe(engine));
      if (nextMesh) setMesh(nextMesh);
    };

    const captureAt = (angle: number) => {
      const engine = engineRef.current;
      const now = performance.now();
      if (engine.views >= STATIONS) return;
      if (now - engine.lastCaptureAt < 380) return;
      const fill = engine.fill;
      if (fill < 0.035 || fill > 0.92) {
        engine.reject = fill < 0.035 ? "Esa vista no tenía objeto. No la guardé." : "Demasiado recorte. Baja la sensibilidad.";
        setStatus(engine.reject);
        return;
      }
      engine.reject = null;
      carveView(engine.volume, maskRef.current, rgbRef.current, PROC, PROC, angle, engine.pitch);
      engine.views += 1;
      engine.lastCaptureAt = now;
      engine.settled = 0;
      if (!engine.hasCompass) engine.yaw = angle;
      if (engine.lastHeading != null && engine.views === 1) {
        engine.heading0 = engine.lastHeading;
        engine.yaw = 0;
        engine.hasCompass = true;
      }
      const nextMesh = extractMesh(engine.volume);
      publish(engine, nextMesh);
      if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") navigator.vibrate(12);
      if (engine.views >= STATIONS && nextMesh) {
        onCompleteRef.current({
          mesh: nextMesh,
          views: engine.views,
          occupiedRatio: occupiedRatio(engine.volume),
        });
      }
    };

    captureRef.current = () => {
      const engine = engineRef.current;
      captureAt(engine.views * STEP);
    };

    const paintOverlay = (mask: Uint8Array) => {
      const canvas = overlayRef.current;
      if (!canvas) return;
      const octx = canvas.getContext("2d");
      if (!octx) return;
      if (canvas.width !== PROC) {
        canvas.width = PROC;
        canvas.height = PROC;
      }
      const image = octx.createImageData(PROC, PROC);
      const pix = image.data;
      const cx = (PROC - 1) / 2;
      const cy = (PROC - 1) / 2;
      const rIn2 = (PROC * RETICLE_RADIUS) ** 2;
      const rOut2 = (PROC * BG_RADIUS) ** 2;
      for (let y = 0; y < PROC; y++) {
        const dy = y - cy;
        for (let x = 0; x < PROC; x++) {
          const dx = x - cx;
          const d2 = dx * dx + dy * dy;
          const i = y * PROC + x;
          const p = i * 4;
          if (mask[i]) {
            pix[p] = 244;
            pix[p + 1] = 244;
            pix[p + 2] = 245;
            pix[p + 3] = 78;
          } else if (d2 > rIn2 && d2 < rOut2) {
            pix[p + 3] = 0;
          } else if (d2 >= rOut2) {
            pix[p] = 9;
            pix[p + 1] = 9;
            pix[p + 2] = 11;
            pix[p + 3] = 110;
          } else {
            pix[p + 3] = 0;
          }
        }
      }
      octx.putImageData(image, 0, 0);
    };

    const tick = () => {
      if (stopped) return;
      raf = requestAnimationFrame(tick);
      if (document.hidden) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || !video.videoWidth) return;
      const side = Math.min(video.videoWidth, video.videoHeight);
      const sx = (video.videoWidth - side) / 2;
      const sy = (video.videoHeight - side) / 2;
      ctx.drawImage(video, sx, sy, side, side, 0, 0, PROC, PROC);
      const frame = ctx.getImageData(0, 0, PROC, PROC);
      const seg = segmentFrame(frame.data, PROC, PROC, sensitivityRef.current);
      maskRef.current.set(seg.mask);
      const rgb = rgbRef.current;
      const src = frame.data;
      for (let i = 0, j = 0; j < rgb.length; i += 4, j += 3) {
        rgb[j] = src[i];
        rgb[j + 1] = src[i + 1];
        rgb[j + 2] = src[i + 2];
      }
      const engine = engineRef.current;
      engine.fill = seg.fill;
      engine.busyness = seg.busyness;

      const prev = prevRef.current;
      if (prev) {
        const flow = estimateFlow(prev, frame.data, PROC, grayA.current, grayB.current);
        if (flow) {
          if (!engine.hasCompass) engine.yaw += flow.yawDelta;
          if (Math.abs(flow.shiftPx) < 1.2) engine.settled += 1;
          else engine.settled = 0;
        } else {
          engine.settled = 0;
        }
      }
      if (!prevRef.current || prevRef.current.length !== frame.data.length) {
        prevRef.current = new Uint8ClampedArray(frame.data.length);
      }
      prevRef.current.set(frame.data);
      paintOverlay(seg.mask);

      if (
        autoRef.current &&
        engine.views > 0 &&
        engine.views < STATIONS &&
        engine.settled > 6 &&
        seg.fill >= 0.05 &&
        seg.fill <= 0.88
      ) {
        const target = engine.views * STEP;
        const previous = (engine.views - 1) * STEP;
        const moved = Math.abs(engine.yaw - previous) > STEP * 0.62;
        let gap = engine.yaw - target;
        gap = Math.atan2(Math.sin(gap), Math.cos(gap));
        if (moved && Math.abs(gap) < 0.22) captureAt(target);
      }

      const now = performance.now();
      if (now - lastHud > 180) {
        lastHud = now;
        setStatus(describe(engine));
        setRatio(occupiedRatio(engine.volume));
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
    };
  }, []);

  const finish = () => {
    const engine = engineRef.current;
    const next = mesh ?? extractMesh(engine.volume);
    if (!next || engine.views < MIN_VIEWS) return;
    onComplete({ mesh: next, views: engine.views, occupiedRatio: occupiedRatio(engine.volume) });
  };

  return (
    <div className="scan-lock mx-auto flex h-dvh w-full max-w-lg flex-col bg-background">
      <header className="top-safe flex items-center justify-between px-5 pb-3">
        <button type="button" className="press min-h-11 text-sm text-muted-foreground" onClick={onCancel}>
          Cancelar
        </button>
        <p className="font-mono text-sm tabular-nums">
          {views}/{STATIONS}
        </p>
        <span className="w-16" />
      </header>

      <div className="relative mx-5 aspect-square overflow-hidden rounded-2xl bg-background">
        <video ref={videoRef} className="absolute inset-0 h-full w-full object-cover" autoPlay playsInline muted />
        <canvas ref={overlayRef} className="pointer-events-none absolute inset-0 h-full w-full" />
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="reticle" />
        </div>
        {mesh ? (
          <div className="absolute bottom-3 left-3 h-24 w-24 overflow-hidden rounded-lg border border-border">
            <ModelViewer mesh={mesh} mode="solid" className="viewer-stage h-full w-full" />
          </div>
        ) : null}
      </div>

      <div className="dock mt-auto flex flex-col gap-4 px-5 pt-4">
        <p className="min-h-11 text-center text-sm leading-relaxed text-muted-foreground" aria-live="polite">
          {status}
        </p>
        <div
          className="flex gap-1"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={STATIONS}
          aria-valuenow={views}
          aria-label="Vistas capturadas"
        >
          {Array.from({ length: STATIONS }, (_, index) => (
            <span
              key={index}
              className={`h-1.5 flex-1 rounded-full ${index < views ? "bg-foreground" : index === views ? "bg-muted-foreground" : "bg-border"}`}
            />
          ))}
        </div>
        <div className="flex items-center justify-center">
          <button type="button" className="shutter" aria-label="Capturar vista" onClick={() => captureRef.current()}>
            <span />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            size="md"
            onClick={() => setAuto((value) => !value)}
            aria-pressed={auto}
          >
            {auto ? "Auto activo" : "Solo manual"}
          </Button>
          <Button variant="primary" size="md" disabled={views < MIN_VIEWS || !mesh} onClick={finish}>
            Listo
          </Button>
        </div>
        <label className="flex min-h-11 items-center gap-3 text-sm text-muted-foreground">
          <span className="w-28 shrink-0">Sensibilidad</span>
          <input
            className="sens"
            type="range"
            min={0.65}
            max={1.7}
            step={0.05}
            value={sensitivity}
            aria-valuetext={sensitivity.toFixed(2)}
            onChange={(event) => setSensitivity(Number(event.target.value))}
          />
        </label>
        <p className="pb-1 text-center text-xs text-subtle">
          {views > 0 ? `Volumen ${Math.round(ratio * 100)}%` : "El botón grande guarda la vista actual."}
        </p>
      </div>
    </div>
  );
}
