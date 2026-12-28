import { useEffect, useRef, useState } from "react";
import type { MeshData } from "@/lib/scan/types";
import { cn } from "@/lib/utils";

type ViewMode = "solid" | "points" | "wire";

export function ModelViewer({
  mesh,
  mode,
  className,
}: {
  mesh: MeshData;
  mode: ViewMode;
  className?: string;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/addons/controls/OrbitControls.js");
      if (disposed) return;

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(0x09090b);
      const camera = new THREE.PerspectiveCamera(34, 1, 0.05, 40);
      camera.position.set(1.35, 0.85, 2.15);

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
      } catch {
        if (!disposed) setFailed(true);
        return;
      }
      if (!renderer.getContext()) {
        renderer.dispose();
        if (!disposed) setFailed(true);
        return;
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.domElement.style.display = "block";
      renderer.domElement.style.width = "100%";
      renderer.domElement.style.height = "100%";
      renderer.domElement.style.touchAction = "none";
      host.appendChild(renderer.domElement);

      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.BufferAttribute(mesh.positions.slice(), 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(mesh.normals.slice(), 3));
      geometry.setAttribute("color", new THREE.BufferAttribute(mesh.colors.slice(), 3));
      geometry.setIndex(new THREE.BufferAttribute(mesh.indices.slice(), 1));
      geometry.computeBoundingBox();
      const center = geometry.boundingBox?.getCenter(new THREE.Vector3()) ?? new THREE.Vector3();
      geometry.translate(-center.x, -center.y, -center.z);
      geometry.computeBoundingSphere();

      let object: import("three").Object3D;
      if (mode === "points") {
        object = new THREE.Points(
          geometry,
          new THREE.PointsMaterial({
            size: 0.028,
            vertexColors: true,
            sizeAttenuation: true,
          }),
        );
      } else if (mode === "wire") {
        object = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true, wireframe: true }));
      } else {
        object = new THREE.Mesh(
          geometry,
          new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.78,
            metalness: 0.04,
          }),
        );
        scene.add(new THREE.HemisphereLight(0xf2f2f4, 0x16161a, 0.9));
        const key = new THREE.DirectionalLight(0xffffff, 1.25);
        key.position.set(2.4, 3.1, 2.2);
        scene.add(key);
        const fill = new THREE.DirectionalLight(0xc5ced8, 0.38);
        fill.position.set(-2.2, 1.1, -1.4);
        scene.add(fill);
      }
      scene.add(object);

      const grid = new THREE.GridHelper(2.4, 8, 0x2a2a2e, 0x1c1c20);
      const radius = geometry.boundingSphere?.radius ?? 0.6;
      grid.position.y = -radius - 0.04;
      scene.add(grid);

      const controls = new OrbitControls(camera, renderer.domElement);
      controls.enablePan = false;
      controls.enableDamping = true;
      controls.dampingFactor = 0.08;
      controls.minDistance = Math.max(0.8, radius * 1.4);
      controls.maxDistance = Math.max(4.5, radius * 6);
      controls.target.set(0, 0, 0);
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      controls.autoRotate = !reduced;
      controls.autoRotateSpeed = 0.7;
      controls.addEventListener("start", () => {
        controls.autoRotate = false;
      });
      controls.update();

      const fit = () => {
        const w = host.clientWidth;
        const h = host.clientHeight;
        if (w < 2 || h < 2) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
      };
      fit();
      const observer = new ResizeObserver(fit);
      observer.observe(host);

      let raf = 0;
      const loop = () => {
        raf = requestAnimationFrame(loop);
        controls.update();
        renderer.render(scene, camera);
      };
      loop();

      cleanup = () => {
        cancelAnimationFrame(raf);
        observer.disconnect();
        controls.dispose();
        geometry.dispose();
        const mat = (object as import("three").Mesh).material;
        if (Array.isArray(mat)) mat.forEach((item) => item.dispose());
        else mat?.dispose();
        renderer.dispose();
        renderer.domElement.remove();
      };
    })().catch(() => {
      if (!disposed) setFailed(true);
    });

    return () => {
      disposed = true;
      cleanup();
    };
  }, [mesh, mode]);

  return (
    <div className={cn("viewer-stage relative h-full min-h-0 w-full", className)} ref={hostRef}>
      {failed ? (
        <p className="flex h-full items-center justify-center px-6 text-center text-sm text-muted-foreground">
          No se pudo iniciar el visor 3D en este navegador.
        </p>
      ) : null}
    </div>
  );
}

export type { ViewMode };
