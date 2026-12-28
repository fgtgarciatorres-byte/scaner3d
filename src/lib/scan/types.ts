export type MeshData = {
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
};

export type SavedScan = {
  id: string;
  name: string;
  createdAt: number;
  views: number;
  faceCount: number;
  occupiedRatio: number;
  positions: Float32Array;
  normals: Float32Array;
  colors: Float32Array;
  indices: Uint32Array;
};

export type ScanPayload = {
  mesh: MeshData;
  views: number;
  occupiedRatio: number;
};

export function faceCountOf(mesh: MeshData): number {
  return mesh.indices.length / 3;
}
