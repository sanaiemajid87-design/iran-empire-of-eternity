import * as THREE from 'three';
import type { TextureBundle } from './textures';

export interface MaterialLibrary {
  sandstone: THREE.MeshStandardMaterial;
  sandstoneDark: THREE.MeshStandardMaterial;
  persianTile: THREE.MeshPhysicalMaterial;
  darkBasalt: THREE.MeshStandardMaterial;
  gardenPaver: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  gold: THREE.MeshPhysicalMaterial;
  bronze: THREE.MeshStandardMaterial;
  iron: THREE.MeshStandardMaterial;
  turquoiseGlow: THREE.MeshStandardMaterial;
  goldGlow: THREE.MeshStandardMaterial;
  flameGlow: THREE.MeshBasicMaterial;
  mirrorGlass: THREE.MeshPhysicalMaterial;
  water: THREE.MeshPhysicalMaterial;
  darkWood: THREE.MeshStandardMaterial;
  cypressFoliage: THREE.MeshStandardMaterial;
  contactShadow: THREE.MeshBasicMaterial;
  inscriptionGlow: THREE.MeshBasicMaterial;
  dispose: () => void;
}

/**
 * Console-grade physically based material library driven by Sobel normal maps,
 * paired roughness maps, clearcoat glazed ceramics, and calibrated antique metals.
 */
export function createMaterialLibrary(
  tex: TextureBundle,
  isSoftwareGl: boolean,
): MaterialLibrary {
  const sandstone = new THREE.MeshStandardMaterial({
    color: 0xf4eadc,
    map: tex.sandstoneMap,
    normalMap: tex.sandstoneNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughnessMap: tex.sandstoneRough,
    roughness: 1.0,
    metalness: 0.03,
    envMapIntensity: isSoftwareGl ? 0.5 : 0.72,
  });

  const sandstoneDark = new THREE.MeshStandardMaterial({
    color: 0x9b7e5e,
    map: tex.sandstoneMap,
    normalMap: tex.sandstoneNormal,
    normalScale: new THREE.Vector2(1.35, 1.35),
    roughnessMap: tex.sandstoneRough,
    roughness: 1.0,
    metalness: 0.06,
    envMapIntensity: isSoftwareGl ? 0.45 : 0.65,
  });

  const persianTile = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: tex.persianTileMap,
    normalMap: tex.persianTileNormal,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: tex.persianTileRough,
    roughness: 0.92,
    metalness: 0.16,
    clearcoat: isSoftwareGl ? 0 : 0.78,
    clearcoatRoughness: 0.16,
    envMapIntensity: isSoftwareGl ? 0.6 : 1.05,
  });

  const darkBasalt = new THREE.MeshStandardMaterial({
    color: 0xe6eaf0,
    map: tex.darkBasaltMap,
    normalMap: tex.darkBasaltNormal,
    normalScale: new THREE.Vector2(1.3, 1.3),
    roughnessMap: tex.darkBasaltRough,
    roughness: 1.0,
    metalness: 0.18,
    envMapIntensity: isSoftwareGl ? 0.55 : 0.9,
  });

  const gardenPaver = new THREE.MeshStandardMaterial({
    color: 0xf0ebe2,
    map: tex.gardenPaverMap,
    normalMap: tex.gardenPaverNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: tex.gardenPaverRough,
    roughness: 1.0,
    metalness: 0.05,
    envMapIntensity: isSoftwareGl ? 0.55 : 0.82,
  });

  const grass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.grassMap,
    normalMap: tex.grassNormal,
    normalScale: new THREE.Vector2(1.15, 1.15),
    roughness: 0.94,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });

  const gold = new THREE.MeshPhysicalMaterial({
    color: 0xdca842,
    metalness: 0.95,
    roughness: 0.2,
    clearcoat: isSoftwareGl ? 0 : 0.7,
    clearcoatRoughness: 0.14,
    envMapIntensity: isSoftwareGl ? 0.8 : 1.25,
  });

  const bronze = new THREE.MeshStandardMaterial({
    color: 0x7b5632,
    metalness: 0.84,
    roughness: 0.38,
    envMapIntensity: isSoftwareGl ? 0.65 : 1.05,
  });

  const iron = new THREE.MeshStandardMaterial({
    color: 0x2b2d34,
    metalness: 0.86,
    roughness: 0.42,
    envMapIntensity: isSoftwareGl ? 0.6 : 0.95,
  });

  const turquoiseGlow = new THREE.MeshStandardMaterial({
    color: 0x2cd4d0,
    emissive: 0x16a2a8,
    emissiveIntensity: 1.9,
    roughness: 0.22,
    metalness: 0.35,
  });

  const goldGlow = new THREE.MeshStandardMaterial({
    color: 0xffd96e,
    emissive: 0xf2a322,
    emissiveIntensity: 2.0,
    roughness: 0.18,
    metalness: 0.65,
  });

  const flameGlow = new THREE.MeshBasicMaterial({
    color: 0xffb347,
    transparent: true,
    opacity: 0.92,
  });

  const mirrorGlass = new THREE.MeshPhysicalMaterial({
    color: 0xd5f7ff,
    metalness: 0.96,
    roughness: 0.04,
    clearcoat: isSoftwareGl ? 0 : 1.0,
    clearcoatRoughness: 0.03,
    envMapIntensity: 1.4,
  });

  const water = new THREE.MeshPhysicalMaterial({
    color: 0x0a4858,
    emissive: 0x052d38,
    emissiveIntensity: 0.46,
    normalMap: tex.waterNormal,
    normalScale: new THREE.Vector2(0.16, 0.16),
    roughness: 0.06,
    metalness: 0.45,
    transparent: true,
    opacity: 0.88,
    clearcoat: isSoftwareGl ? 0 : 1.0,
    clearcoatRoughness: 0.04,
    envMapIntensity: isSoftwareGl ? 0.85 : 1.5,
  });

  const darkWood = new THREE.MeshStandardMaterial({
    color: 0x3b2517,
    roughness: 0.88,
    metalness: 0.04,
    envMapIntensity: 0.35,
  });

  const cypressFoliage = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: tex.foliageMap,
    normalMap: tex.foliageNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughness: 0.88,
    metalness: 0.02,
    envMapIntensity: 0.38,
  });

  const contactShadow = new THREE.MeshBasicMaterial({
    map: tex.contactShadowMap,
    transparent: true,
    depthWrite: false,
    opacity: 0.58,
  });

  const inscriptionGlow = new THREE.MeshBasicMaterial({
    map: tex.inscriptionMap,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const list = [
    sandstone,
    sandstoneDark,
    persianTile,
    darkBasalt,
    gardenPaver,
    grass,
    gold,
    bronze,
    iron,
    turquoiseGlow,
    goldGlow,
    flameGlow,
    mirrorGlass,
    water,
    darkWood,
    cypressFoliage,
    contactShadow,
    inscriptionGlow,
  ];

  return {
    sandstone,
    sandstoneDark,
    persianTile,
    darkBasalt,
    gardenPaver,
    grass,
    gold,
    bronze,
    iron,
    turquoiseGlow,
    goldGlow,
    flameGlow,
    mirrorGlass,
    water,
    darkWood,
    cypressFoliage,
    contactShadow,
    inscriptionGlow,
    dispose: () => {
      for (const m of list) m.dispose();
    },
  };
}
