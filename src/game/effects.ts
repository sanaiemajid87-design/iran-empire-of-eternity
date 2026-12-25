import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  life: number;
  maxLife: number;
  vx: number;
  vy: number;
  vz: number;
  gravity: number;
}

const MAX_BURST_PARTICLES = 180;

/**
 * Zero-GC pooled particle bursts + ambient drifting dust + Ancient Light shockwave dome.
 */
export class EffectsSystem {
  public readonly group = new THREE.Group();

  private burstPositions = new Float32Array(MAX_BURST_PARTICLES * 3);
  private burstColors = new Float32Array(MAX_BURST_PARTICLES * 3);
  private burstSlots: ParticleSlot[] = [];
  private burstCursor = 0;
  private burstGeo: THREE.BufferGeometry;
  private burstPoints: THREE.Points;

  private dustCount = 260;
  private dustPositions: Float32Array;
  private dustGeo: THREE.BufferGeometry;
  private dustPoints: THREE.Points;

  private pulseMesh: THREE.Mesh;
  private pulseRing: THREE.Mesh;
  private pulseMat: THREE.MeshBasicMaterial;
  private ringMat: THREE.MeshBasicMaterial;
  private pulseTime = -1;
  private readonly pulseDuration = 1.05;

  private readonly tmpColor = new THREE.Color();

  constructor(particleMap: THREE.CanvasTexture, initialDustCount = 260) {
    this.dustCount = initialDustCount;

    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      this.burstSlots.push({
        active: false,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        gravity: 0,
      });
      this.burstPositions[i * 3 + 1] = -999;
    }

    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute('position', new THREE.BufferAttribute(this.burstPositions, 3));
    this.burstGeo.setAttribute('color', new THREE.BufferAttribute(this.burstColors, 3));
    const burstMat = new THREE.PointsMaterial({
      size: 0.42,
      map: particleMap,
      transparent: true,
      depthWrite: false,
      vertexColors: true,
      blending: THREE.AdditiveBlending,
    });
    this.burstPoints = new THREE.Points(this.burstGeo, burstMat);
    this.burstPoints.frustumCulled = false;
    this.group.add(this.burstPoints);

    // Ambient suspended dust motes
    this.dustPositions = new Float32Array(this.dustCount * 3);
    for (let i = 0; i < this.dustCount; i++) {
      const r = Math.sqrt(Math.random()) * 32;
      const a = Math.random() * Math.PI * 2;
      this.dustPositions[i * 3] = Math.cos(a) * r;
      this.dustPositions[i * 3 + 1] = 0.6 + Math.random() * 11;
      this.dustPositions[i * 3 + 2] = Math.sin(a) * r;
    }
    this.dustGeo = new THREE.BufferGeometry();
    this.dustGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    const dustMat = new THREE.PointsMaterial({
      size: 0.24,
      color: 0xf4d898,
      map: particleMap,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.dustPoints = new THREE.Points(this.dustGeo, dustMat);
    this.dustPoints.frustumCulled = false;
    this.group.add(this.dustPoints);

    // Ancient Light expanding sphere pulse
    this.pulseMat = new THREE.MeshBasicMaterial({
      color: 0xf7cd62,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.pulseMesh = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 16), this.pulseMat);
    this.pulseMesh.visible = false;
    this.group.add(this.pulseMesh);

    this.ringMat = new THREE.MeshBasicMaterial({
      color: 0xffe8a3,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    });
    this.pulseRing = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.0, 48), this.ringMat);
    this.pulseRing.rotation.x = -Math.PI / 2;
    this.pulseRing.visible = false;
    this.group.add(this.pulseRing);
  }

  setDustColor(hex: number): void {
    (this.dustPoints.material as THREE.PointsMaterial).color.setHex(hex);
  }

  spawnBurst(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    count: number,
    speed = 4.5,
    gravity = -8,
  ): void {
    this.tmpColor.setHex(colorHex);
    for (let i = 0; i < count; i++) {
      const idx = this.burstCursor;
      this.burstCursor = (this.burstCursor + 1) % MAX_BURST_PARTICLES;
      const slot = this.burstSlots[idx];
      slot.active = true;
      slot.life = 0;
      slot.maxLife = 0.35 + Math.random() * 0.45;
      const theta = Math.random() * Math.PI * 2;
      const elev = Math.random() * 0.8 + 0.15;
      const spd = speed * (0.45 + Math.random() * 0.75);
      slot.vx = Math.cos(theta) * spd;
      slot.vy = elev * spd;
      slot.vz = Math.sin(theta) * spd;
      slot.gravity = gravity;

      this.burstPositions[idx * 3] = x;
      this.burstPositions[idx * 3 + 1] = y;
      this.burstPositions[idx * 3 + 2] = z;

      this.burstColors[idx * 3] = this.tmpColor.r;
      this.burstColors[idx * 3 + 1] = this.tmpColor.g;
      this.burstColors[idx * 3 + 2] = this.tmpColor.b;
    }
    this.burstGeo.attributes.position.needsUpdate = true;
    this.burstGeo.attributes.color.needsUpdate = true;
  }

  triggerAncientLightPulse(x: number, y: number, z: number): void {
    this.pulseTime = 0;
    this.pulseMesh.position.set(x, y + 1.0, z);
    this.pulseRing.position.set(x, y + 0.12, z);
    this.pulseMesh.visible = true;
    this.pulseRing.visible = true;
    this.spawnBurst(x, y + 1.1, z, 0xf2b945, 24, 6.2, -1.5);
  }

  update(dt: number, elapsed: number): void {
    let anyDirty = false;
    for (let i = 0; i < MAX_BURST_PARTICLES; i++) {
      const s = this.burstSlots[i];
      if (!s.active) continue;
      anyDirty = true;
      s.life += dt;
      if (s.life >= s.maxLife) {
        s.active = false;
        this.burstPositions[i * 3 + 1] = -999;
        continue;
      }
      s.vy += s.gravity * dt;
      this.burstPositions[i * 3] += s.vx * dt;
      this.burstPositions[i * 3 + 1] += s.vy * dt;
      this.burstPositions[i * 3 + 2] += s.vz * dt;
    }
    if (anyDirty) {
      this.burstGeo.attributes.position.needsUpdate = true;
    }

    // Drift suspended dust softly
    for (let i = 0; i < this.dustCount; i++) {
      const idx = i * 3;
      this.dustPositions[idx + 1] += Math.sin(elapsed * 0.7 + i) * 0.12 * dt + 0.09 * dt;
      if (this.dustPositions[idx + 1] > 11.5) {
        this.dustPositions[idx + 1] = 0.5;
      }
    }
    this.dustGeo.attributes.position.needsUpdate = true;

    // Update Ancient Light expanding wave
    if (this.pulseTime >= 0) {
      this.pulseTime += dt;
      const t = this.pulseTime / this.pulseDuration;
      if (t >= 1) {
        this.pulseTime = -1;
        this.pulseMesh.visible = false;
        this.pulseRing.visible = false;
      } else {
        const eased = 1 - Math.pow(1 - t, 3);
        const radius = 0.8 + eased * 18.5;
        this.pulseMesh.scale.setScalar(radius);
        this.pulseMat.opacity = (1 - t) * 0.075;
        this.pulseRing.scale.setScalar(radius * 1.15);
        this.ringMat.opacity = (1 - t) * 0.48;
      }
    }
  }

  dispose(): void {
    this.burstGeo.dispose();
    (this.burstPoints.material as THREE.Material).dispose();
    this.dustGeo.dispose();
    (this.dustPoints.material as THREE.Material).dispose();
    this.pulseMesh.geometry.dispose();
    this.pulseMat.dispose();
    this.pulseRing.geometry.dispose();
    this.ringMat.dispose();
  }
}
