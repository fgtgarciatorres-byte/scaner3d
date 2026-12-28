import { DEFAULT_PITCH } from "./constants";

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
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Permiso de cámara denegado. Actívalo en el navegador y vuelve a intentar.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError" || name === "OverconstrainedError") {
    return "No encontré una cámara utilizable en este dispositivo.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "La cámara está en uso por otra aplicación.";
  }
  if (typeof window !== "undefined" && !window.isSecureContext) {
    return "La cámara del navegador solo se abre en una conexión segura.";
  }
  return "No pude abrir la cámara.";
}
