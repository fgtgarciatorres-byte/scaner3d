/** Square processing resolution for silhouette + flow. */
export const PROC = 128;

/** Orbit stations. Even spacing keeps the visual hull stable. */
export const STATIONS = 16;

/** Minimum captures before the mesh can be finished. */
export const MIN_VIEWS = 6;

/** Voxel grid along each axis. The volume is the cube [-1, 1]³. */
export const RESOLUTION = 36;

/** Camera distance from the origin, in volume units. */
export const RADIUS = 2.35;

/** Horizontal field of view of the square center crop, radians. */
export const HFOV = (56 * Math.PI) / 180;

/** Default elevation when the phone does not report tilt. ~21°. */
export const DEFAULT_PITCH = 0.36;

/** Reticle radius as a fraction of the square frame. */
export const RETICLE_RADIUS = 0.31;

/** Background model is sampled outside this radius. */
export const BG_RADIUS = 0.44;

export const STEP = (Math.PI * 2) / STATIONS;
