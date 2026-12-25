import { useRef } from 'react';
import { formatTimeMMSS } from '../game/rules';
import type { HudSnapshot } from '../game/types';
import { BagIcon, PauseIcon, RestartIcon, SealIcon, SoundIcon, SunLightIcon } from './PersianEmblem';

interface HudOverlayProps {
  hud: HudSnapshot;
  isTouchDevice: boolean;
  onPause: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onOpenInventory: () => void;
  onSkipCinematic: () => void;
  onTouchMove: (x: number, y: number) => void;
  onTouchAction: (code: string) => void;
  onTouchSprint: (active: boolean) => void;
  onTouchBlock: (active: boolean) => void;
  onTouchCameraDrag: (dx: number, dy: number) => void;
}

export function HudOverlay({
  hud,
  isTouchDevice,
  onPause,
  onToggleMute,
  onRestart,
  onOpenInventory,
  onSkipCinematic,
  onTouchMove,
  onTouchAction,
  onTouchSprint,
  onTouchBlock,
  onTouchCameraDrag,
}: HudOverlayProps) {
  const joyOrigin = useRef<{ x: number; y: number } | null>(null);
  const camDragRef = useRef<{ x: number; y: number } | null>(null);

  if (hud.phase === 'cinematic') {
    return (
      <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-6 md:p-10">
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onSkipCinematic}
            className="pointer-events-auto game-surface px-4 py-2 text-sm text-[#f5ecd9] hover:border-[#f8d47b] transition-colors cursor-pointer whitespace-nowrap"
          >
            رد کردن
          </button>
        </div>
        <div className="mx-auto max-w-2xl text-center">
          <div className="game-surface px-6 py-4 rounded-sm">
            {hud.subtitleSpeakerFa && (
              <div className="text-xs font-semibold text-[#f8d47b] mb-1">
                {hud.subtitleSpeakerFa}
              </div>
            )}
            <p className="text-base md:text-lg leading-relaxed text-[#f5ecd9]">
              {hud.subtitleFa}
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (hud.phase !== 'playing') return null;

  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / hud.maxHp) * 100));
  const energyPct = Math.max(0, Math.min(100, (hud.energy / hud.maxEnergy) * 100));
  const staminaPct = Math.max(0, Math.min(100, (hud.stamina / hud.maxStamina) * 100));

  const mapSize = 96;
  const mapScale = (mapSize * 0.44) / Math.max(24, hud.levelRadius);

  return (
    <div className="fixed inset-0 z-20 pointer-events-none overflow-hidden">
      {/* Low-HP / Impact Peripheral Vignette */}
      {(hud.damageFlash > 0.01 || hud.hp <= 28) && (
        <div
          className="fixed inset-0 pointer-events-none transition-opacity duration-100"
          style={{
            background:
              'radial-gradient(circle at center, rgba(0,0,0,0) 48%, rgba(194,65,54,0.52) 100%)',
            opacity: Math.max(hud.damageFlash, hud.hp <= 28 ? 0.35 : 0),
          }}
        />
      )}

      {/* TOP-RIGHT: Vitality, Ancient Light Energy, Seals (RTL primary gaze corner) */}
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 flex flex-col gap-1.5 sm:gap-2.5 w-[166px] sm:w-64">
        <div className="game-surface px-2.5 py-2 sm:px-3.5 sm:py-2.5 rounded-sm flex flex-col gap-1.5 sm:gap-2">
          {/* Health bar with delayed damage ghost */}
          <div className="flex items-center justify-between text-[11px] sm:text-xs hud-text-shadow">
            <span className="text-[#e8d9bd] font-medium">جان</span>
            <span className="tabular-nums font-bold text-[#f5ecd9]">{hud.hp}</span>
          </div>
          <div className="relative h-2 sm:h-2.5 w-full bg-[#241913] overflow-hidden border border-[#5c4328]">
            <div
              className="absolute inset-y-0 right-0 bg-[#f0c05a] transition-[width] duration-300"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className="absolute inset-y-0 right-0 bg-[#c24136] transition-[width] duration-75"
              style={{ width: `${hpPct}%` }}
            />
          </div>

          {/* Ancient Light Energy */}
          <div className="flex items-center justify-between text-[11px] sm:text-xs hud-text-shadow">
            <span className="text-[#f8d47b] font-medium">نور باستانی</span>
            <span className="tabular-nums font-semibold text-[#f8d47b]">{hud.energy}</span>
          </div>
          <div className="relative h-1.5 sm:h-2 w-full bg-[#1d1810] overflow-hidden border border-[#6e5425]">
            <div
              className="absolute inset-y-0 right-0 bg-[#e4b54f] transition-[width] duration-100"
              style={{ width: `${energyPct}%` }}
            />
          </div>

          {/* Stamina */}
          <div className="relative h-1 sm:h-1.5 w-full bg-[#152020] overflow-hidden">
            <div
              className="absolute inset-y-0 right-0 bg-[#49d1cf] transition-[width] duration-75"
              style={{ width: `${staminaPct}%` }}
            />
          </div>
        </div>

        {/* Golden Seals sockets + Timer */}
        <div className="game-surface px-2 py-1.5 sm:px-3 sm:py-2 rounded-sm flex items-center justify-between gap-1.5 sm:gap-2">
          <div className="flex items-center gap-1 sm:gap-1.5" aria-label={`مُهرها ${hud.sealsFound} از ${hud.sealsTotal}`}>
            {Array.from({ length: hud.sealsTotal }).map((_, idx) => (
              <SealIcon key={idx} filled={idx < hud.sealsFound} className="w-4 h-4 sm:w-5 sm:h-5" />
            ))}
          </div>
          <div className="text-[10px] sm:text-xs text-[#d8b584] tabular-nums whitespace-nowrap">
            {hud.collectiblesFound}/{hud.collectiblesTotal}
            <span className="mx-1 opacity-50">·</span>
            {formatTimeMMSS(hud.elapsedSec)}
          </div>
        </div>
      </div>

      {/* TOP-LEFT: Utility icon buttons + Objective + Compact Minimap */}
      <div className="fixed top-3 left-3 sm:top-4 sm:left-4 flex flex-col items-start gap-2 sm:gap-2.5 max-w-[180px] sm:max-w-[240px]">
        <div className="flex items-center gap-1 sm:gap-1.5 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label="توقف بازی"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="game-surface w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-sm text-[#f5ecd9] hover:border-[#f8d47b] transition-colors cursor-pointer"
          >
            <PauseIcon />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label={hud.muted ? 'فعال کردن صدا' : 'قطع صدا'}
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="game-surface w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-sm text-[#f5ecd9] hover:border-[#f8d47b] transition-colors cursor-pointer"
          >
            <SoundIcon muted={hud.muted} />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="کوله‌پشتی و آثار"
            onClick={(e) => {
              e.currentTarget.blur();
              onOpenInventory();
            }}
            className="game-surface w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-sm text-[#f8d47b] hover:border-[#f8d47b] transition-colors cursor-pointer"
          >
            <BagIcon />
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-label="شروع مجدد مرحله"
            onClick={(e) => {
              e.currentTarget.blur();
              onRestart();
            }}
            className="game-surface w-8 h-8 sm:w-9 sm:h-9 flex items-center justify-center rounded-sm text-[#d8b584] hover:border-[#f8d47b] transition-colors cursor-pointer"
          >
            <RestartIcon />
          </button>
        </div>

        <div className="game-surface px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-sm text-right w-full">
          <div className="text-[10px] sm:text-[11px] text-[#e4b54f] font-semibold leading-tight">
            مرحله {hud.levelId} · {hud.levelTitleFa}
          </div>
          <div className="text-[10px] sm:text-xs text-[#f5ecd9] mt-0.5 leading-snug">
            {hud.objectiveFa}
          </div>
        </div>

        {/* Live 3D Coordinate Minimap (hidden on tiny phones to save viewport) */}
        <div className="hidden sm:block game-surface p-1.5 rounded-full">
          <svg
            width={mapSize}
            height={mapSize}
            viewBox={`${-mapSize / 2} ${-mapSize / 2} ${mapSize} ${mapSize}`}
            aria-label="نقشه محیط"
          >
            <circle cx="0" cy="0" r={mapSize / 2 - 2} fill="#14110e" stroke="#6d5633" strokeWidth="1" />
            {hud.minimapMarkers.map((m, idx) => {
              const mx = m.x * mapScale;
              const mz = m.z * mapScale;
              const color =
                m.kind === 'seal'
                  ? '#f8d47b'
                  : m.kind === 'enemy'
                    ? '#e04f43'
                    : m.kind === 'gate'
                      ? m.active
                        ? '#49d1cf'
                        : '#8c7a62'
                      : m.kind === 'puzzle'
                        ? '#56d1ce'
                        : '#d8b584';
              const r = m.kind === 'gate' ? 4.2 : m.kind === 'seal' ? 3.5 : 2.6;
              return <circle key={idx} cx={mx} cy={mz} r={r} fill={color} />;
            })}
            <g
              transform={`translate(${hud.minimapPlayer.x * mapScale} ${hud.minimapPlayer.z * mapScale}) rotate(${(-hud.minimapPlayer.yaw * 180) / Math.PI + 180})`}
            >
              <polygon points="0,-5 3.6,4 0,2 -3.6,4" fill="#ffffff" />
            </g>
          </svg>
        </div>
      </div>

      {/* TOP-CENTER: Boss Health Bar (Ancient Sentinel) */}
      {hud.boss.active && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 w-[min(420px,62vw)]">
          <div className="game-surface px-4 py-2 rounded-sm">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="font-bold text-[#f8d47b]">{hud.boss.nameFa}</span>
              <span className="tabular-nums text-[#e8d9bd]">
                {hud.boss.hp} / {hud.boss.maxHp}
              </span>
            </div>
            <div className="relative h-2.5 w-full bg-[#241412] overflow-hidden border border-[#8e6730]">
              <div
                className="absolute inset-y-0 right-0 bg-[#d9462f] transition-[width] duration-100"
                style={{ width: `${Math.max(0, (hud.boss.hp / hud.boss.maxHp) * 100)}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* CENTER-LOW: Contextual Toast & Interact Prompt (raised cleanly above mobile controls) */}
      <div
        className={`fixed left-1/2 -translate-x-1/2 flex flex-col items-center gap-2 max-w-[90vw] ${
          isTouchDevice ? 'bottom-36' : 'bottom-20'
        }`}
      >
        {hud.promptKey && hud.promptLabelFa && (
          <div className="game-surface px-4 py-2 rounded-sm flex items-center gap-2.5 animate-hud-in">
            <span className="w-6 h-6 flex items-center justify-center bg-[#e4b54f] text-[#140e08] font-bold text-xs rounded-sm">
              {hud.promptKey}
            </span>
            <span className="text-sm font-medium text-[#f5ecd9] whitespace-nowrap">
              {hud.promptLabelFa}
            </span>
          </div>
        )}
        {hud.toastFa && (
          <div className="game-surface px-4 py-1.5 rounded-sm text-xs sm:text-sm text-[#f8d47b] text-center">
            {hud.toastFa}
          </div>
        )}
      </div>

      {/* BOTTOM-CENTER (Desktop): Compact Action Key Strip */}
      {!isTouchDevice && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex items-center gap-3 text-xs text-[#efe2c7] whitespace-nowrap bg-[#100c09]/72 px-4 py-1.5 rounded-sm border border-[#e4b54f]/20">
          <span className="flex items-center gap-1.5">
            <SunLightIcon className="w-4 h-4" />
            <span className={hud.lightActive ? 'text-[#f8d47b] font-bold' : ''}>
              [F] نور باستانی
            </span>
          </span>
          <span className="opacity-40">·</span>
          <span>[کلیک چپ] ضربه</span>
          <span className="opacity-40">·</span>
          <span>[U] ضربه سنگین</span>
          <span className="opacity-40">·</span>
          <span className={hud.isBlocking ? 'text-[#49d1cf] font-bold' : ''}>[کلیک راست] دفاع</span>
          <span className="opacity-40">·</span>
          <span>[Q] جاخالی</span>
          <span className="opacity-40">·</span>
          <span>[Space] پرش</span>
        </div>
      )}

      {/* MOBILE TOUCH CONTROLS (Virtual Joystick + Camera Drag + Action Buttons) */}
      {isTouchDevice && (
        <>
          {/* Left-side invisible camera drag area cleared from top buttons & bottom action pad */}
          <div
            className="fixed top-24 bottom-36 left-0 w-1/2 pointer-events-auto touch-none"
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) camDragRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (!t || !camDragRef.current) return;
              onTouchCameraDrag((t.clientX - camDragRef.current.x) * 1.4, (t.clientY - camDragRef.current.y) * 1.4);
              camDragRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchEnd={() => {
              camDragRef.current = null;
            }}
            onTouchCancel={() => {
              camDragRef.current = null;
            }}
          />

          {/* Virtual Movement Joystick (bottom-right) */}
          <div
            className="fixed bottom-6 right-5 w-28 h-28 rounded-full border-2 border-[#e4b54f]/55 bg-[#120e0a]/60 pointer-events-auto flex items-center justify-center touch-none select-none"
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) joyOrigin.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              const t = e.touches[0];
              if (!t || !joyOrigin.current) return;
              const dx = (t.clientX - joyOrigin.current.x) / 42;
              const dy = -(t.clientY - joyOrigin.current.y) / 42;
              const len = Math.hypot(dx, dy);
              const s = len > 1 ? 1 / len : 1;
              onTouchMove(dx * s, dy * s);
            }}
            onTouchEnd={() => {
              joyOrigin.current = null;
              onTouchMove(0, 0);
            }}
            onTouchCancel={() => {
              joyOrigin.current = null;
              onTouchMove(0, 0);
            }}
          >
            <div className="w-11 h-11 rounded-full bg-[#e4b54f]/80 border border-[#fff2c6]" />
          </div>

          {/* Mobile Action Cluster (bottom-left): complete parity with desktop controls */}
          <div className="fixed bottom-5 left-3 grid grid-cols-4 gap-1.5 pointer-events-auto select-none">
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('KeyF');
              }}
              className="game-surface w-11 h-11 rounded-full text-[11px] font-bold text-[#f8d47b] flex items-center justify-center touch-none cursor-pointer"
            >
              نور
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('KeyE');
              }}
              className="game-surface w-11 h-11 rounded-full text-[11px] font-bold text-[#49d1cf] flex items-center justify-center touch-none cursor-pointer"
            >
              تعامل
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('Space');
              }}
              className="game-surface w-11 h-11 rounded-full text-[11px] font-bold text-[#f5ecd9] flex items-center justify-center touch-none cursor-pointer"
            >
              پرش
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchSprint(true);
              }}
              onPointerUp={() => onTouchSprint(false)}
              onPointerCancel={() => onTouchSprint(false)}
              onPointerLeave={() => onTouchSprint(false)}
              className="game-surface w-11 h-11 rounded-full text-[10px] text-[#dfd0b2] flex items-center justify-center touch-none cursor-pointer"
            >
              دویدن
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('KeyQ');
              }}
              className="game-surface w-11 h-11 rounded-full text-[10px] text-[#e8d9bd] flex items-center justify-center touch-none cursor-pointer"
            >
              جاخالی
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchBlock(true);
              }}
              onPointerUp={() => onTouchBlock(false)}
              onPointerCancel={() => onTouchBlock(false)}
              onPointerLeave={() => onTouchBlock(false)}
              className="game-surface w-11 h-11 rounded-full text-[10px] text-[#49d1cf] flex items-center justify-center touch-none cursor-pointer"
            >
              دفاع
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('KeyU');
              }}
              className="game-surface w-11 h-11 rounded-full text-[10px] font-bold text-[#49d1cf] border border-[#49d1cf]/70 flex items-center justify-center touch-none cursor-pointer"
            >
              سنگین
            </button>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onTouchAction('MouseLeft');
              }}
              className="w-11 h-11 rounded-full bg-[#c24136] border border-[#f8d47b] text-[11px] font-bold text-white flex items-center justify-center touch-none cursor-pointer"
            >
              ضربه
            </button>
          </div>
        </>
      )}
    </div>
  );
}
