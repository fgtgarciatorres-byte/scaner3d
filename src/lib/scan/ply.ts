import type { MeshData } from "./types";

export function meshToPly(mesh: MeshData): string {
  const verts = mesh.positions.length / 3;
  const faces = mesh.indices.length / 3;
  const lines = [
    "ply",
    "format ascii 1.0",
    "comment Volum scan",
    `element vertex ${verts}`,
    "property float x",
    "property float y",
    "property float z",
    "property float nx",
    "property float ny",
    "property float nz",
    "property uchar red",
    "property uchar green",
    "property uchar blue",
    `element face ${faces}`,
    "property list uchar int vertex_indices",
    "end_header",
  ];
  for (let i = 0; i < verts; i++) {
    const p = i * 3;
    const r = clampByte(mesh.colors[p] * 255);
    const g = clampByte(mesh.colors[p + 1] * 255);
    const b = clampByte(mesh.colors[p + 2] * 255);
    lines.push(
      `${mesh.positions[p].toFixed(5)} ${mesh.positions[p + 1].toFixed(5)} ${mesh.positions[p + 2].toFixed(5)} ${mesh.normals[p].toFixed(4)} ${mesh.normals[p + 1].toFixed(4)} ${mesh.normals[p + 2].toFixed(4)} ${r} ${g} ${b}`,
    );
  }
  for (let i = 0; i < mesh.indices.length; i += 3) {
    lines.push(`3 ${mesh.indices[i]} ${mesh.indices[i + 1]} ${mesh.indices[i + 2]}`);
  }
  return lines.join("\n");
}

function clampByte(value: number): number {
  if (value < 0) return 0;
  if (value > 255) return 255;
  return Math.round(value);
}

export function downloadPly(mesh: MeshData, filename: string) {
  const blob = new Blob([meshToPly(mesh)], { type: "application/octet-stream" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename.endsWith(".ply") ? filename : `${filename}.ply`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function safeFileName(name: string): string {
  const cleaned = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9áéíóúüñ]+/gi, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "volum";
}
