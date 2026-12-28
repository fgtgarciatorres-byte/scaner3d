import { buildDemoMesh } from "./demo";

export async function run(): Promise<void> {
  const started = performance.now();
  const result = await buildDemoMesh();
  if (!result) throw new Error("demo mesh was null");
  const { mesh, occupiedRatio } = result;
  const faces = mesh.indices.length / 3;
  const verts = mesh.positions.length / 3;
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (let i = 0; i < mesh.positions.length; i += 3) {
    const x = mesh.positions[i];
    const y = mesh.positions[i + 1];
    const z = mesh.positions[i + 2];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (z < minZ) minZ = z;
    if (z > maxZ) maxZ = z;
  }
  const height = maxY - minY;
  const width = Math.max(maxX - minX, maxZ - minZ);
  const ms = Math.round(performance.now() - started);
  console.log(
    JSON.stringify({
      faces,
      verts,
      occupiedRatio: Number(occupiedRatio.toFixed(4)),
      height: Number(height.toFixed(3)),
      width: Number(width.toFixed(3)),
      ms,
    }),
  );
  if (faces < 200) throw new Error(`too few faces: ${faces}`);
  if (occupiedRatio < 0.008 || occupiedRatio > 0.28) {
    throw new Error(`occupied ratio out of range: ${occupiedRatio}`);
  }
  if (height < width * 1.05) throw new Error(`pawn not taller than wide: h=${height} w=${width}`);
  for (let i = 0; i < mesh.normals.length; i++) {
    if (!Number.isFinite(mesh.normals[i])) throw new Error("non-finite normal");
  }
}
