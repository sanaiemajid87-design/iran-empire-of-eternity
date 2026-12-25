import { useState } from 'react';
import { LEVEL_METAS } from '../game/levels';
import { formatTimeMMSS } from '../game/rules';
import { ACHIEVEMENTS } from '../game/save';
import type {
  EndRunSnapshot,
  GameSettings,
  GraphicsQuality,
  InventoryItem,
  LevelId,
  SaveData,
} from '../game/types';
import { SealIcon, ShamsehEmblem } from './PersianEmblem';

export type ActiveModal = 'none' | 'levels' | 'settings' | 'credits' | 'inventory';

interface TitleScreenProps {
  hasSave: boolean;
  onNewGame: () => void;
  onContinue: () => void;
  onOpenLevels: () => void;
  onOpenSettings: () => void;
  onOpenCredits: () => void;
}

export function TitleScreen({
  hasSave,
  onNewGame,
  onContinue,
  onOpenLevels,
  onOpenSettings,
  onOpenCredits,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-30 pointer-events-none flex flex-col justify-between">
      {/* Measured contrast scrim on the right side for crisp Persian title typography */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(270deg, rgba(12,9,6,0.9) 0%, rgba(12,9,6,0.56) 44%, rgba(12,9,6,0.08) 76%, rgba(12,9,6,0.0) 100%)',
        }}
      />

      <div />

      {/* Right-aligned Persian Title Lockup over calm negative space */}
      <div className="relative z-10 pr-8 md:pr-16 lg:pr-24 max-w-2xl flex flex-col items-start gap-6">
        <div className="flex items-center gap-4">
          <ShamsehEmblem className="w-16 h-16 shrink-0" />
          <div>
            <h1 className="text-4xl md:text-5xl lg:text-6xl font-extrabold text-[#f5ecd9] leading-tight hud-text-shadow whitespace-nowrap">
              رازِ نقش
            </h1>
            <div className="font-display-latin text-xs md:text-sm text-[#e4b54f] mt-1 tracking-[0.16em] whitespace-nowrap" dir="ltr">
              RAZ-E NAGHSH · THE LOST LEGACY
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 w-full max-w-[270px] pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={onNewGame}
            className="w-full py-3.5 px-6 bg-[#e4b54f] hover:bg-[#f2ca6b] text-[#150f08] font-bold text-base rounded-sm transition-colors cursor-pointer whitespace-nowrap shadow-lg"
          >
            شروع بازی
          </button>

          {hasSave && (
            <button
              type="button"
              onClick={onContinue}
              className="w-full py-2.5 px-5 game-surface hover:border-[#f8d47b] text-[#f5ecd9] font-semibold text-sm rounded-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              ادامه بازی
            </button>
          )}

          <div className="flex items-center gap-4 pt-1 text-sm text-[#d8c4a0]">
            <button
              type="button"
              onClick={onOpenLevels}
              className="hover:text-[#f8d47b] transition-colors cursor-pointer whitespace-nowrap"
            >
              انتخاب مرحله
            </button>
            <span aria-hidden="true" className="opacity-35">·</span>
            <button
              type="button"
              onClick={onOpenSettings}
              className="hover:text-[#f8d47b] transition-colors cursor-pointer whitespace-nowrap"
            >
              تنظیمات
            </button>
            <span aria-hidden="true" className="opacity-35">·</span>
            <button
              type="button"
              onClick={onOpenCredits}
              className="hover:text-[#f8d47b] transition-colors cursor-pointer whitespace-nowrap"
            >
              سازندگان
            </button>
          </div>
        </div>
      </div>

      {/* Bottom flat control hint line */}
      <div className="relative z-10 pb-4 px-4 flex justify-center">
        <div className="bg-[#100c09]/72 border border-[#e4b54f]/18 px-4 py-1.5 rounded-sm text-xs text-[#efe2c7] text-center whitespace-nowrap overflow-hidden text-ellipsis max-w-[95vw]">
          WASD حرکت · Space پرش · Shift دویدن · F نور باستانی · E تعامل · کلیک چپ حمله · کلیک راست دفاع · Esc توقف
        </div>
      </div>
    </div>
  );
}

interface PauseModalProps {
  onResume: () => void;
  onRestart: () => void;
  onOpenLevels: () => void;
  onOpenSettings: () => void;
  onReturnTitle: () => void;
}

export function PauseModal({
  onResume,
  onRestart,
  onOpenLevels,
  onOpenSettings,
  onReturnTitle,
}: PauseModalProps) {
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-4">
      <div className="game-surface w-full max-w-sm p-6 rounded-sm flex flex-col gap-3 animate-hud-in">
        <h2 className="text-2xl font-bold text-[#f8d47b] text-center mb-1">توقف بازی</h2>
        <button
          type="button"
          onClick={onResume}
          className="w-full py-2.5 bg-[#e4b54f] hover:bg-[#f2ca6b] text-[#150f08] font-bold rounded-sm cursor-pointer"
        >
          ادامه
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="w-full py-2.5 game-surface hover:border-[#f8d47b] text-[#f5ecd9] rounded-sm cursor-pointer"
        >
          شروع مجدد مرحله
        </button>
        <button
          type="button"
          onClick={onOpenLevels}
          className="w-full py-2.5 game-surface hover:border-[#f8d47b] text-[#f5ecd9] rounded-sm cursor-pointer"
        >
          انتخاب مرحله
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="w-full py-2.5 game-surface hover:border-[#f8d47b] text-[#f5ecd9] rounded-sm cursor-pointer"
        >
          تنظیمات
        </button>
        <button
          type="button"
          onClick={onReturnTitle}
          className="w-full py-2 text-sm text-[#d8b584] hover:text-[#f8d47b] cursor-pointer mt-1"
        >
          بازگشت به منوی اصلی
        </button>
      </div>
    </div>
  );
}

interface LevelSelectModalProps {
  save: SaveData;
  onSelect: (id: LevelId) => void;
  onClose: () => void;
}

export function LevelSelectModal({ save, onSelect, onClose }: LevelSelectModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="game-surface w-full max-w-2xl p-6 rounded-sm flex flex-col gap-5 animate-hud-in">
        <div className="flex items-center justify-between border-b border-[#e4b54f]/25 pb-3">
          <h2 className="text-xl font-bold text-[#f8d47b]">انتخاب مرحله</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-[#d8b584] hover:text-[#f5ecd9] cursor-pointer"
          >
            بستن
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {LEVEL_METAS.map((lvl) => {
            const completed = save.completedLevels.includes(lvl.id);
            const best = save.bestTimesSec[lvl.id];
            return (
              <div
                key={lvl.id}
                className="flex flex-col justify-between p-4 bg-[#1a140f] border border-[#e4b54f]/25 rounded-sm gap-3"
              >
                <div>
                  <div className="text-xs text-[#d8b584] mb-1">مرحله {lvl.id}</div>
                  <h3 className="text-base font-bold text-[#f5ecd9]">{lvl.titleFa}</h3>
                  <div className="text-[11px] text-[#e4b54f]/80 font-display-latin mt-0.5" dir="ltr">
                    {lvl.subtitleEn}
                  </div>
                  <p className="text-xs text-[#cfc0a6] mt-2 leading-relaxed">{lvl.summaryFa}</p>
                </div>
                <div className="flex flex-col gap-2">
                  <div className="text-[11px] text-[#b8a586] tabular-nums">
                    {completed ? 'تکمیل شده' : 'آماده کاوش'}
                    {best !== undefined ? ` · بهترین زمان ${formatTimeMMSS(best)}` : ''}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelect(lvl.id)}
                    className="w-full py-2 bg-[#e4b54f] hover:bg-[#f2ca6b] text-[#150f08] font-bold text-sm rounded-sm cursor-pointer"
                  >
                    ورود به مرحله
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (partial: Partial<GameSettings>) => void;
  onResetSave: () => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onChange, onResetSave, onClose }: SettingsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="game-surface w-full max-w-md p-6 rounded-sm flex flex-col gap-4 animate-hud-in">
        <div className="flex items-center justify-between border-b border-[#e4b54f]/25 pb-3">
          <h2 className="text-xl font-bold text-[#f8d47b]">تنظیمات</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-[#d8b584] hover:text-[#f5ecd9] cursor-pointer"
          >
            بستن
          </button>
        </div>

        {/* Graphics Quality */}
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm text-[#f5ecd9]">کیفیت گرافیک</span>
          <div className="flex gap-1 bg-[#1b140e] p-1 rounded-sm border border-[#e4b54f]/20">
            {([
              ['low', 'ضعیف'],
              ['medium', 'متوسط'],
              ['high', 'عالی'],
            ] as Array<[GraphicsQuality, string]>).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onChange({ quality: val })}
                className={`px-3 py-1 text-xs rounded-sm cursor-pointer transition-colors ${
                  settings.quality === val
                    ? 'bg-[#e4b54f] text-[#150f08] font-bold'
                    : 'text-[#d8c4a0] hover:text-[#f5ecd9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Shadow Quality */}
        <div className="flex items-center justify-between gap-4">
          <span className="text-sm text-[#f5ecd9]">سایه‌ها</span>
          <div className="flex gap-1 bg-[#1b140e] p-1 rounded-sm border border-[#e4b54f]/20">
            {([
              ['off', 'خاموش'],
              ['low', 'متوسط'],
              ['high', 'دقیق'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => onChange({ shadowQuality: val })}
                className={`px-3 py-1 text-xs rounded-sm cursor-pointer transition-colors ${
                  settings.shadowQuality === val
                    ? 'bg-[#e4b54f] text-[#150f08] font-bold'
                    : 'text-[#d8c4a0] hover:text-[#f5ecd9]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Resolution Scale */}
        <label className="flex flex-col gap-1.5 text-sm">
          <div className="flex justify-between">
            <span>مقیاس وضوح</span>
            <span className="tabular-nums text-[#e4b54f]">{Math.round(settings.resolutionScale * 100)}%</span>
          </div>
          <input
            type="range"
            min={0.6}
            max={1.4}
            step={0.1}
            value={settings.resolutionScale}
            onChange={(e) => onChange({ resolutionScale: Number(e.target.value) })}
            className="persian-range w-full"
          />
        </label>

        {/* Mouse Sensitivity */}
        <label className="flex flex-col gap-1.5 text-sm">
          <div className="flex justify-between">
            <span>حساسیت دوربین</span>
            <span className="tabular-nums text-[#e4b54f]">{settings.mouseSensitivity.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0.4}
            max={2.4}
            step={0.1}
            value={settings.mouseSensitivity}
            onChange={(e) => onChange({ mouseSensitivity: Number(e.target.value) })}
            className="persian-range w-full"
          />
        </label>

        {/* Music Volume */}
        <label className="flex flex-col gap-1.5 text-sm">
          <div className="flex justify-between">
            <span>صدای موسیقی</span>
            <span className="tabular-nums text-[#e4b54f]">{Math.round(settings.musicVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.musicVolume}
            onChange={(e) => onChange({ musicVolume: Number(e.target.value) })}
            className="persian-range w-full"
          />
        </label>

        {/* SFX Volume */}
        <label className="flex flex-col gap-1.5 text-sm">
          <div className="flex justify-between">
            <span>افکت‌های صوتی</span>
            <span className="tabular-nums text-[#e4b54f]">{Math.round(settings.sfxVolume * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.sfxVolume}
            onChange={(e) => onChange({ sfxVolume: Number(e.target.value) })}
            className="persian-range w-full"
          />
        </label>

        {/* Delete Progress with confirmation dialog */}
        <div className="pt-2 border-t border-[#e4b54f]/20">
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="text-xs text-[#e0746b] hover:text-[#ff9c94] cursor-pointer"
            >
              پاک کردن تمام پیشرفت ذخیره‌شده
            </button>
          ) : (
            <div className="flex items-center justify-between gap-2 bg-[#2b1412] p-2.5 rounded-sm border border-[#c24136]/50">
              <span className="text-xs text-[#ffd7d3]">آیا از حذف پیشرفت مطمئن هستید؟</span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onResetSave();
                    setConfirmReset(false);
                  }}
                  className="px-3 py-1 bg-[#c24136] text-white text-xs rounded-sm cursor-pointer"
                >
                  بله
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-3 py-1 bg-[#2c221b] text-[#f5ecd9] text-xs rounded-sm cursor-pointer"
                >
                  خیر
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface InventoryModalProps {
  items: InventoryItem[];
  save: SaveData;
  onClose: () => void;
}

export function InventoryModal({ items, save, onClose }: InventoryModalProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="game-surface w-full max-w-lg p-6 rounded-sm flex flex-col gap-4 max-h-[82vh] overflow-y-auto animate-hud-in">
        <div className="flex items-center justify-between border-b border-[#e4b54f]/25 pb-3">
          <h2 className="text-xl font-bold text-[#f8d47b]">کوله‌پشتی و دستاوردها</h2>
          <button
            type="button"
            onClick={onClose}
            className="text-sm text-[#d8b584] hover:text-[#f5ecd9] cursor-pointer"
          >
            بستن
          </button>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-[#d8b584] mb-2">آثار یافت‌شده در این مرحله</h3>
          {items.length === 0 ? (
            <p className="text-xs text-[#a89578]">هنوز اثری یافت نشده است. با کاوش در تالار و تاباندن نور باستانی (F) آثار را بیابید.</p>
          ) : (
            <div className="flex flex-col gap-2">
              {items.map((item) => (
                <div key={item.id} className="p-3 bg-[#1a140f] border border-[#e4b54f]/20 rounded-sm flex items-start gap-2.5">
                  <SealIcon filled className="w-5 h-5 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-sm font-bold text-[#f5ecd9]">{item.titleFa}</div>
                    <p className="text-xs text-[#c7b69a] mt-0.5">{item.loreFa}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-[#e4b54f]/20">
          <h3 className="text-sm font-semibold text-[#d8b584] mb-2">دستاوردها</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {ACHIEVEMENTS.map((ach) => {
              const unlocked = save.achievements.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`p-2.5 rounded-sm border text-xs ${
                    unlocked
                      ? 'bg-[#1f1911] border-[#e4b54f]/55 text-[#f5ecd9]'
                      : 'bg-[#14100d] border-[#423526] text-[#7a6b57]'
                  }`}
                >
                  <div className="font-bold">{ach.titleFa}</div>
                  <div className="text-[11px] mt-0.5 opacity-85">{ach.descFa}</div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

export function CreditsModal({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="game-surface w-full max-w-md p-6 rounded-sm flex flex-col gap-4 text-center animate-hud-in">
        <ShamsehEmblem className="w-12 h-12 mx-auto" />
        <h2 className="text-2xl font-bold text-[#f8d47b]">رازِ نقش: میراث گمشده</h2>
        <p className="text-sm text-[#e0d0b5] leading-relaxed">
          ماجراجویی سه‌بعدی الهام‌گرفته از شکوه معماری هخامنشی، هنر کاشی‌کاری ایرانی و افسانه‌های نور و سایه.
        </p>
        <div className="text-xs text-[#b8a586] space-y-1">
          <div>گرافیک سه‌بعدی: Three.js و WebGL 2</div>
          <div>صدا و موسیقی: سنتز رویه‌ای Web Audio API</div>
          <div>طراحی محیط و پازل: تالار فراموش‌شده، باغ آینه، شهر تاریکی جاودان</div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="mt-2 py-2.5 bg-[#e4b54f] hover:bg-[#f2ca6b] text-[#150f08] font-bold rounded-sm cursor-pointer"
        >
          بستن
        </button>
      </div>
    </div>
  );
}

interface EndRunModalProps {
  snap: EndRunSnapshot;
  onPrimary: () => void;
  onReturnTitle: () => void;
}

export function EndRunModal({ snap, onPrimary, onReturnTitle }: EndRunModalProps) {
  const isVictory = snap.outcome === 'victory';
  const isClear = snap.outcome === 'level_clear';
  const title = isVictory
    ? 'میراث گمشده احیا شد!'
    : isClear
      ? 'مرحله با موفقیت گشوده شد'
      : 'سفر ناتمام ماند';
  const subtitle = isVictory
    ? 'آرمان نخستین شعله را برافروخت — او خود آخرین نگهبان نور در دل تاریخ بود.'
    : isClear
      ? `دروازه ${snap.levelTitleFa} گشوده شد.`
      : 'سایه‌ها بر آرمان غلبه کردند. دوباره برخیزید.';
  const primaryLabel = isClear ? 'ورود به مرحله بعد' : isVictory ? 'بازی دوباره' : 'تلاش مجدد';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/72 p-4">
      <div className="game-surface w-full max-w-md p-6 rounded-sm flex flex-col gap-5 text-center animate-hud-in">
        <ShamsehEmblem className="w-14 h-14 mx-auto" />
        <div>
          <h2 className="text-2xl font-bold text-[#f8d47b]">{title}</h2>
          <p className="text-sm text-[#e0d0b5] mt-1.5 leading-relaxed">{subtitle}</p>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center bg-[#18120c] p-3 rounded-sm border border-[#e4b54f]/20">
          <div>
            <div className="text-lg font-bold text-[#f8d47b] tabular-nums">
              {snap.sealsFound}/{snap.sealsTotal}
            </div>
            <div className="text-[11px] text-[#b8a586]">مُهرهای طلایی</div>
          </div>
          <div>
            <div className="text-lg font-bold text-[#49d1cf] tabular-nums">
              {formatTimeMMSS(snap.clearTimeSec)}
            </div>
            <div className="text-[11px] text-[#b8a586]">زمان</div>
          </div>
          <div>
            <div className="text-lg font-bold text-[#f5ecd9] tabular-nums">
              {snap.enemiesDefeated}
            </div>
            <div className="text-[11px] text-[#b8a586]">دشمنان شکست‌خورده</div>
          </div>
        </div>

        <div className="flex flex-col gap-2">
          <button
            type="button"
            data-start="true"
            onClick={onPrimary}
            className="w-full py-3 bg-[#e4b54f] hover:bg-[#f2ca6b] text-[#150f08] font-bold rounded-sm cursor-pointer"
          >
            {primaryLabel}
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="w-full py-2 text-sm text-[#d8b584] hover:text-[#f8d47b] cursor-pointer"
          >
            بازگشت به منوی اصلی
          </button>
        </div>
      </div>
    </div>
  );
}
