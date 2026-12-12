/**
 * Camera-projection mapping for painted arenas.
 *
 * Each arena painting is treated as a photo taken by a virtual camera standing
 * where the fight camera usually is. The floor and back wall are real 3D
 * surfaces whose texture coordinates come from projecting them through that
 * virtual camera, so from the normal fight view the painting looks exactly as
 * drawn, fighters stand on its floor, and when the camera pans or zooms the
 * floor moves with correct perspective. Pure maths, no Babylon imports.
 */

export interface ProjectionParams {
  /** Painting width / height. */
  aspect: number;
  /** Row (0 = top, 1 = bottom) where the floor meets the back of the room. */
  horizon: number;
  /** Row where the fighters' feet should sit (centre of the stage). */
  floor: number;
}

export interface VirtualCamera {
  x: number; y: number; z: number;
  /** Pitch in radians, positive = looking up. */
  pitch: number;
  /** Vertical field of view, radians. */
  fov: number;
  aspect: number;
  /** z of the back wall (world units). */
  wallZ: number;
}

export const CAM_Y = 1.75;
export const CAM_Z = -9.5;
export const CAM_FOV = 0.84;

export function solveCamera(p: ProjectionParams): VirtualCamera {
  const t = Math.tan(CAM_FOV / 2);
  const feetAngle = Math.atan((p.floor - 0.5) * 2 * t); // below the optical axis
  const a0 = Math.atan(CAM_Y / -CAM_Z); // below horizontal
  const pitch = feetAngle - a0;
  const wallAngle = Math.atan((p.horizon - 0.5) * 2 * t);
  const depression = Math.max(0.035, wallAngle - pitch);
  const dist = CAM_Y / Math.tan(depression);
  const wallZ = Math.min(45, Math.max(4, CAM_Z + dist));
  return { x: 0, y: CAM_Y, z: CAM_Z, pitch, fov: CAM_FOV, aspect: p.aspect, wallZ };
}

/** Texture coordinates (u right, v down from the top) of a world point seen by the virtual camera. */
export function projectUV(c: VirtualCamera, x: number, y: number, z: number): [number, number] {
  const dx = x - c.x, dy = y - c.y, dz = z - c.z;
  const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
  const zc = Math.max(0.05, dy * sp + dz * cp);
  const yc = dy * cp - dz * sp;
  const t = Math.tan(c.fov / 2);
  const u = 0.5 + dx / (zc * t * c.aspect) / 2;
  const v = 0.5 - yc / (zc * t) / 2;
  return [u, v];
}
