import { createFileRoute } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { HomeScreen } from "@/components/home-screen";
import { ReviewScreen } from "@/components/review-screen";
import { ScanScreen } from "@/components/scan-screen";
import { deleteScan, listScans, saveScan } from "@/lib/scan/db";
import { buildDemoMesh } from "@/lib/scan/demo";
import { cameraErrorMessage, requestMotionPermission } from "@/lib/scan/orient";
import { faceCountOf, type MeshData, type SavedScan, type ScanPayload } from "@/lib/scan/types";

export const Route = createFileRoute("/")({ component: Home });

type Screen =
  | { name: "home" }
  | { name: "scan"; stream: MediaStream }
  | {
      name: "review";
      mesh: MeshData;
      views: number;
      occupiedRatio: number;
      title: string;
      savedId: string | null;
    };

function defaultName(): string {
  const now = new Date();
  const date = new Intl.DateTimeFormat("es", { day: "numeric", month: "short" }).format(now);
  const time = new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit" }).format(now);
  return `Escaneo ${date} ${time}`;
}

function Home() {
  const [screen, setScreen] = useState<Screen>({ name: "home" });
  const [scans, setScans] = useState<SavedScan[]>([]);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [demoProgress, setDemoProgress] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    try {
      setScans(await listScans());
    } catch {
      setScans([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function startScan() {
    setCameraError(null);
    try {
      await requestMotionPermission();
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Este navegador no permite usar la cámara.");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: "environment" },
          width: { ideal: 1280 },
          height: { ideal: 1280 },
        },
      });
      setScreen({ name: "scan", stream });
    } catch (error) {
      setCameraError(cameraErrorMessage(error));
    }
  }

  async function openDemo() {
    setCameraError(null);
    setDemoProgress(0);
    try {
      const result = await buildDemoMesh((fraction) => setDemoProgress(fraction));
      if (!result) {
        setCameraError("No pude tallar el ejemplo.");
        return;
      }
      setScreen({
        name: "review",
        mesh: result.mesh,
        views: result.views,
        occupiedRatio: result.occupiedRatio,
        title: "Peón de ejemplo",
        savedId: null,
      });
    } finally {
      setDemoProgress(null);
    }
  }

  async function saveCurrent(name: string) {
    if (screen.name !== "review") return;
    const id = screen.savedId ?? crypto.randomUUID();
    await saveScan({
      id,
      name,
      createdAt: Date.now(),
      views: screen.views,
      faceCount: faceCountOf(screen.mesh),
      occupiedRatio: screen.occupiedRatio,
      positions: screen.mesh.positions,
      normals: screen.mesh.normals,
      colors: screen.mesh.colors,
      indices: screen.mesh.indices,
    });
    setScreen({ ...screen, savedId: id, title: name });
    await refresh();
  }

  if (screen.name === "scan") {
    return (
      <ScanScreen
        stream={screen.stream}
        onCancel={() => setScreen({ name: "home" })}
        onComplete={(payload: ScanPayload) =>
          setScreen({
            name: "review",
            mesh: payload.mesh,
            views: payload.views,
            occupiedRatio: payload.occupiedRatio,
            title: defaultName(),
            savedId: null,
          })
        }
      />
    );
  }

  if (screen.name === "review") {
    return (
      <ReviewScreen
        key={screen.savedId ?? screen.title}
        mesh={screen.mesh}
        views={screen.views}
        occupiedRatio={screen.occupiedRatio}
        initialName={screen.title}
        saved={screen.savedId !== null}
        onBack={() => {
          void refresh();
          setScreen({ name: "home" });
        }}
        onSave={saveCurrent}
      />
    );
  }

  return (
    <HomeScreen
      scans={scans}
      cameraError={cameraError}
      demoProgress={demoProgress}
      onScan={() => {
        void startScan();
      }}
      onDemo={() => {
        void openDemo();
      }}
      onOpen={(scan) =>
        setScreen({
          name: "review",
          mesh: {
            positions: scan.positions,
            normals: scan.normals,
            colors: scan.colors,
            indices: scan.indices,
          },
          views: scan.views,
          occupiedRatio: scan.occupiedRatio,
          title: scan.name,
          savedId: scan.id,
        })
      }
      onDelete={(id) => {
        void deleteScan(id).then(refresh);
      }}
    />
  );
}
