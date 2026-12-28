import { DEFAULT_PITCH } from "./constants";

export function inEmbeddedFrame(): boolean {
  try {
    return window.top !== window.self;
  } catch {
    return true;
  }
}

/** Starts immediately. Call it inside the click, before any await, or Firefox never prompts. */
export function beginCamera(): Promise<MediaStream> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    return Promise.reject(new Error("no-media"));
  }
  if (!window.isSecureContext) {
    return Promise.reject(new DOMException("La cámara exige https.", "SecurityError"));
  }
  return navigator.mediaDevices.getUserMedia({
    video: { facingMode: { ideal: "environment" } },
    audio: false,
  });
}

export async function requestMotionPermission(): Promise<void> {
  if (typeof DeviceOrientationEvent === "undefined") return;
  const ctor = DeviceOrientationEvent as unknown as {
    requestPermission?: () => Promise<string>;
  };
  if (typeof ctor.requestPermission !== "function") return;
  try {
    await ctor.requestPermission();
  } catch {
    /* Denied motion still leaves the manual shutter. */
  }
}

/** beta 90 ≈ phone upright. Smaller beta means the rear camera looks downward. */
export function pitchFromBeta(beta: number | null): number {
  if (beta == null || Number.isNaN(beta)) return DEFAULT_PITCH;
  const pitch = ((90 - beta) * Math.PI) / 180;
  return Math.min(0.95, Math.max(0.02, pitch));
}

export function cameraErrorMessage(error: unknown): string {
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "La cámara solo se abre en una página https, no en un archivo descargado.";
  }
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    if (typeof window !== "undefined" && inEmbeddedFrame()) {
      return "Firefox bloquea la cámara dentro de esta vista. Ábrela en una pestaña y pulsa Permitir.";
    }
    return "El navegador no dio permiso. En la barra de direcciones, el icono de la cámara, elige Permitir.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return "No encontré una cámara utilizable en este dispositivo.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "La cámara está en uso por otra aplicación.";
  }
  if (error instanceof Error && error.message === "no-media") {
    return "Este navegador no permite usar la cámara.";
  }
  return "No pude abrir la cámara.";
}
