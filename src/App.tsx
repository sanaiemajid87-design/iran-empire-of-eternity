import { useEffect, useRef, useState } from 'react';
import { HudOverlay } from './components/HudOverlay';
import {
  CreditsModal,
  EndRunModal,
  InventoryModal,
  LevelSelectModal,
  PauseModal,
  SettingsModal,
  TitleScreen,
  type ActiveModal,
} from './components/Menus';
import { RazGameEngine } from './game/engine';
import { loadSaveData, resetSaveData, updateSavedSettings } from './game/save';
import type { EndRunSnapshot, GameSettings, HudSnapshot, LevelId, SaveData } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RazGameEngine | null>(null);

  const [save, setSave] = useState<SaveData>(() => loadSaveData());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [modal, setModal] = useState<ActiveModal>('none');
  const [endSnap, setEndSnap] = useState<EndRunSnapshot | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState(false);

  useEffect(() => {
    const checkTouch = () => {
      setIsTouchDevice(
        window.matchMedia('(pointer: coarse)').matches || window.innerWidth <= 768,
      );
    };
    checkTouch();
    window.addEventListener('resize', checkTouch);
    return () => window.removeEventListener('resize', checkTouch);
  }, []);

  useEffect(() => {
    if (modal === 'none') return;
    const onEscapeCapture = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.stopPropagation();
        e.preventDefault();
        const closingInventory = modal === 'inventory';
        setModal('none');
        if (closingInventory) {
          engineRef.current?.resume();
        }
      }
    };
    window.addEventListener('keydown', onEscapeCapture, true);
    return () => window.removeEventListener('keydown', onEscapeCapture, true);
  }, [modal]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initialSave = loadSaveData();
    const engine = new RazGameEngine(container, initialSave, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onRunEnded: (snapshot, updatedSave) => {
        setEndSnap(snapshot);
        setSave(updatedSave);
      },
      onSaveChanged: (updated) => setSave(updated),
    });
    engineRef.current = engine;

    // Support ?autostart=1 for instant play / verification
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const requestedLvl = Number(params.get('level'));
      const lvl: LevelId = requestedLvl === 2 || requestedLvl === 3 ? requestedLvl : 1;
      engine.startNewGame(lvl, true);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSettingsChange = (partial: Partial<GameSettings>) => {
    setSave((prev) => {
      const next = updateSavedSettings(prev, partial);
      engineRef.current?.applyQualitySettings(next.settings);
      return next;
    });
  };

  const handleResetSave = () => {
    const fresh = resetSaveData();
    setSave(fresh);
    engineRef.current?.updateSaveData(fresh);
  };

  const handleStartLevel = (id: LevelId, skipCinematic = true) => {
    setModal('none');
    setEndSnap(null);
    engineRef.current?.startNewGame(id, skipCinematic);
  };

  const handleEndPrimary = () => {
    if (!endSnap) return;
    setEndSnap(null);
    if (endSnap.outcome === 'level_clear' && endSnap.levelId < 3) {
      engineRef.current?.startNewGame((endSnap.levelId + 1) as LevelId, false);
    } else if (endSnap.outcome === 'victory') {
      engineRef.current?.startNewGame(1, true);
    } else {
      engineRef.current?.restartLevel();
    }
  };

  const phase = hud?.phase ?? 'title';

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#0e0b08]" dir="rtl">
      {/* Isolated WebGL canvas container (never torn down by React HUD updates) */}
      <div
        ref={mountRef}
        data-testid="game-canvas-mount"
        className="fixed inset-0 w-full h-full z-0"
      />

      {phase === 'title' && (
        <TitleScreen
          hasSave={save.hasStarted}
          onNewGame={() => handleStartLevel(1, false)}
          onContinue={() => {
            setModal('none');
            engineRef.current?.continueGame();
          }}
          onOpenLevels={() => setModal('levels')}
          onOpenSettings={() => setModal('settings')}
          onOpenCredits={() => setModal('credits')}
        />
      )}

      {hud && (
        <HudOverlay
          hud={hud}
          isTouchDevice={isTouchDevice}
          onPause={() => engineRef.current?.pause()}
          onToggleMute={() => engineRef.current?.toggleMute()}
          onRestart={() => engineRef.current?.restartLevel()}
          onOpenInventory={() => {
            engineRef.current?.pause();
            setModal('inventory');
          }}
          onSkipCinematic={() => engineRef.current?.skipCinematic()}
          onTouchMove={(x, y) => engineRef.current?.setTouchMove(x, y)}
          onTouchAction={(code) => engineRef.current?.triggerAction(code)}
          onTouchSprint={(a) => engineRef.current?.setTouchSprint(a)}
          onTouchBlock={(a) => engineRef.current?.setTouchBlock(a)}
          onTouchCameraDrag={(dx, dy) => engineRef.current?.rotateCameraByTouch(dx, dy)}
        />
      )}

      {phase === 'paused' && modal === 'none' && (
        <PauseModal
          onResume={() => engineRef.current?.resume()}
          onRestart={() => {
            setModal('none');
            engineRef.current?.restartLevel();
          }}
          onOpenLevels={() => setModal('levels')}
          onOpenSettings={() => setModal('settings')}
          onReturnTitle={() => {
            setModal('none');
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {phase === 'gameover' && endSnap && (
        <EndRunModal
          snap={endSnap}
          onPrimary={handleEndPrimary}
          onReturnTitle={() => {
            setEndSnap(null);
            engineRef.current?.returnToTitle();
          }}
        />
      )}

      {modal === 'levels' && (
        <LevelSelectModal
          save={save}
          onSelect={(id) => handleStartLevel(id, id !== 1)}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'settings' && (
        <SettingsModal
          settings={save.settings}
          onChange={handleSettingsChange}
          onResetSave={handleResetSave}
          onClose={() => setModal('none')}
        />
      )}

      {modal === 'credits' && <CreditsModal onClose={() => setModal('none')} />}

      {modal === 'inventory' && hud && (
        <InventoryModal
          items={hud.inventory}
          save={save}
          onClose={() => {
            setModal('none');
            engineRef.current?.resume();
          }}
        />
      )}
    </main>
  );
}
