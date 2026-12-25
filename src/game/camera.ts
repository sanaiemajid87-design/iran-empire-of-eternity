import * as THREE from 'three';
import type { AABB } from './types';

/**
 * Smooth collision-aware third-person adventure camera with trauma shake
 * and cinematic framing transitions.
 */
export class ThirdPersonCamera {
  public yaw = Math.PI; // Facing -Z into the hall on spawn
  public pitch = 0.28;
  public distance = 6.8;
  public targetDistance = 6.8;
  public trauma = 0;

  private readonly currentPos = new THREE.Vector3(0, 4, 8);
  private readonly currentLook = new THREE.Vector3(0, 1.5, 0);
  private readonly desiredPos = new THREE.Vector3();
  private readonly desiredLook = new THREE.Vector3();
  private readonly scratchVec = new THREE.Vector3();

  resetBehindTarget(
    x: number,
    y: number,
    z: number,
    facingYaw: number,
    camera?: THREE.PerspectiveCamera,
  ): void {
    this.yaw = facingYaw;
    this.pitch = 0.26;
    this.currentLook.set(x, y + 1.55, z);
    const horiz = Math.cos(this.pitch) * this.distance;
    const vert = Math.sin(this.pitch) * this.distance;
    this.currentPos.set(
      x - Math.sin(this.yaw) * horiz,
      y + 1.65 + vert,
      z - Math.cos(this.yaw) * horiz,
    );
    if (camera) {
      camera.position.copy(this.currentPos);
      camera.lookAt(this.currentLook);
    }
  }

  addTrauma(amount: number): void {
    this.trauma = Math.min(1.0, this.trauma + amount);
  }

  rotate(dx: number, dy: number, sensitivity: number): void {
    const s = 0.0026 * sensitivity;
    this.yaw -= dx * s;
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * s, -0.05, 0.92);
  }

  adjustZoom(deltaY: number): void {
    this.targetDistance = THREE.MathUtils.clamp(this.targetDistance + deltaY * 0.004, 4.2, 10.5);
  }

  updateTitleTour(
    camera: THREE.PerspectiveCamera,
    elapsed: number,
    targetX: number,
    targetY: number,
    targetZ: number,
  ): void {
    const angle = Math.sin(elapsed * 0.16) * 0.42 + 0.35;
    const dist = 7.4;
    this.desiredPos.set(
      targetX + Math.sin(angle) * dist,
      targetY + 3.05 + Math.sin(elapsed * 0.28) * 0.25,
      targetZ + Math.cos(angle) * dist,
    );
    // Offset slightly so Arman and the sanctuary sit comfortably on the left/center while right RTL space holds the title
    this.desiredLook.set(targetX + 1.1, targetY + 1.65, targetZ - 2.2);
    this.currentPos.lerp(this.desiredPos, 0.04);
    this.currentLook.lerp(this.desiredLook, 0.04);
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }

  updateCinematic(
    camera: THREE.PerspectiveCamera,
    dt: number,
    camPos: [number, number, number],
    camLook: [number, number, number],
  ): void {
    const alpha = 1 - Math.exp(-3.4 * dt);
    this.desiredPos.set(camPos[0], camPos[1], camPos[2]);
    this.desiredLook.set(camLook[0], camLook[1], camLook[2]);
    this.currentPos.lerp(this.desiredPos, alpha);
    this.currentLook.lerp(this.desiredLook, alpha);
    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);
  }

  updateFollow(
    camera: THREE.PerspectiveCamera,
    dt: number,
    targetX: number,
    targetY: number,
    targetZ: number,
    colliders: readonly AABB[],
    isSprinting: boolean,
  ): void {
    this.distance = THREE.MathUtils.damp(this.distance, this.targetDistance, 8, dt);

    // Subtle dynamic FOV boost when sprinting
    const targetFov = isSprinting ? 64 : 58;
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 7, dt);
      camera.updateProjectionMatrix();
    }

    this.desiredLook.set(targetX, targetY + 1.55, targetZ);

    let effDist = this.distance;
    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);
    const cosP = Math.cos(this.pitch);
    const sinP = Math.sin(this.pitch);

    // March backwards from player to pull camera in before clipping into walls or thick pillars
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const testDist = (this.distance * s) / steps;
      const tx = targetX - sinY * cosP * testDist;
      const ty = targetY + 1.65 + sinP * testDist;
      const tz = targetZ - cosY * cosP * testDist;
      let hit = false;
      for (let i = 0; i < colliders.length; i++) {
        const b = colliders[i];
        if (b.maxY < 1.2) continue;
        if (
          tx > b.minX - 0.35 &&
          tx < b.maxX + 0.35 &&
          tz > b.minZ - 0.35 &&
          tz < b.maxZ + 0.35 &&
          ty < b.maxY
        ) {
          hit = true;
          break;
        }
      }
      if (hit) {
        effDist = Math.max(2.3, testDist - 0.45);
        break;
      }
    }

    this.desiredPos.set(
      targetX - sinY * cosP * effDist,
      Math.max(1.05, targetY + 1.65 + sinP * effDist),
      targetZ - cosY * cosP * effDist,
    );

    const smoothPos = 1 - Math.exp(-11 * dt);
    const smoothLook = 1 - Math.exp(-14 * dt);
    this.currentPos.lerp(this.desiredPos, smoothPos);
    this.currentLook.lerp(this.desiredLook, smoothLook);

    // Decaying trauma^2 camera shake
    this.scratchVec.copy(this.currentPos);
    if (this.trauma > 0.001) {
      const shake = this.trauma * this.trauma;
      this.scratchVec.x += (Math.random() * 2 - 1) * 0.45 * shake;
      this.scratchVec.y += (Math.random() * 2 - 1) * 0.32 * shake;
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
    }

    camera.position.copy(this.scratchVec);
    camera.lookAt(this.currentLook);
  }
}
