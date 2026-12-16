import { useEffect, useRef, useState, type FC } from 'react';
import malePortraitUrl from '../assets/images/hero_portrait_male_1797414013895.jpg';
import femalePortraitUrl from '../assets/images/hero_portrait_female_1797414014106.jpg';
import {
  PLAYER_SPRITE_HEIGHT,
  PLAYER_SPRITE_WIDTH,
  WORLD_META,
  WORLD_ORDER,
} from '../game/constants';
import { buildPlayerSpriteFrame } from '../game/sprites';
import type { PlayerGender, SeasonWorldId } from '../game/types';

interface TitleScreenProps {
  selectedGender: PlayerGender;
  selectedWorld: SeasonWorldId;
  onSelectGender: (gender: PlayerGender) => void;
  onSelectWorld: (worldId: SeasonWorldId) => void;
  onStart: () => void;
}

interface CharacterSpec {
  id: PlayerGender;
  label: string;
  roleTitle: string;
  traitLine: string;
  portraitUrl: string;
  portraitAlt: string;
  accent: string;
  backdrop: string;
}

const CHARACTER_OPTIONS: readonly CharacterSpec[] = [
  {
    id: 'male',
    label: 'Nam',
    roleTitle: 'Lãng Khách Lam',
    traitLine: 'Kiếm cổ ngữ · Áo choàng lam',
    portraitUrl: malePortraitUrl,
    portraitAlt: 'Chân dung nhân vật nam Lãng Khách Lam cầm kiếm cổ ngữ',
    accent: '#5bc2e8',
    backdrop: 'radial-gradient(circle at 50% 35%, rgba(39, 98, 128, 0.42), rgba(16, 20, 28, 0.96))',
  },
  {
    id: 'female',
    label: 'Nữ',
    roleTitle: 'Thánh Nữ Đỏ',
    traitLine: 'Trượng nguyên tố · Trâm hoa anh đào',
    portraitUrl: femalePortraitUrl,
    portraitAlt: 'Chân dung nhân vật nữ Thánh Nữ Đỏ cầm trượng nguyên tố',
    accent: '#f07da0',
    backdrop: 'radial-gradient(circle at 50% 35%, rgba(145, 42, 74, 0.42), rgba(16, 20, 28, 0.96))',
  },
];

const HeroPixelPreview: FC<{ gender: PlayerGender; active: boolean }> = ({
  gender,
  active,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const frames = [
      buildPlayerSpriteFrame(gender, 'down', 0),
      buildPlayerSpriteFrame(gender, 'down', 1),
      buildPlayerSpriteFrame(gender, 'down', 0),
      buildPlayerSpriteFrame(gender, 'down', 2),
    ];

    let step = 0;
    const renderFrame = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      const frame = active ? frames[step % frames.length] : frames[0];
      ctx.drawImage(frame, 0, 0, canvas.width, canvas.height);
    };

    renderFrame();
    if (!active) return;

    const id = window.setInterval(() => {
      step = (step + 1) % frames.length;
      renderFrame();
    }, 240);

    return () => window.clearInterval(id);
  }, [gender, active]);

  return (
    <canvas
      ref={canvasRef}
      width={PLAYER_SPRITE_WIDTH * 2}
      height={PLAYER_SPRITE_HEIGHT * 2}
      aria-hidden="true"
      className="pixel-canvas block h-14 w-11 sm:h-16 sm:w-13"
    />
  );
};

export const TitleScreen: FC<TitleScreenProps> = ({
  selectedGender,
  selectedWorld,
  onSelectGender,
  onSelectWorld,
  onStart,
}) => {
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const activeCharacter =
    CHARACTER_OPTIONS.find((c) => c.id === selectedGender) ?? CHARACTER_OPTIONS[0];

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col items-center justify-between overflow-y-auto px-3 py-3 sm:px-6 sm:py-6"
      style={{
        background:
          'radial-gradient(circle at 50% 42%, rgba(16, 20, 28, 0.44) 0%, rgba(14, 17, 24, 0.78) 72%, rgba(11, 13, 19, 0.92) 100%)',
      }}
    >
      <div className="hidden h-1 sm:block" aria-hidden="true" />

      <main className="my-auto flex w-full max-w-2xl flex-col items-center text-center">
        {/* Compact Crest + Title Lockup */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          <svg
            width="42"
            height="42"
            viewBox="0 0 22 22"
            shapeRendering="crispEdges"
            aria-hidden="true"
            className="h-9 w-9 shrink-0 drop-shadow-[0_3px_0_rgba(11,13,19,0.9)] sm:h-11 sm:w-11"
          >
            <rect x="4" y="1" width="14" height="1" fill="#f5ebd6" />
            <rect x="4" y="20" width="14" height="1" fill="#f5ebd6" />
            <rect x="1" y="4" width="1" height="14" fill="#f5ebd6" />
            <rect x="20" y="4" width="1" height="14" fill="#f5ebd6" />
            <rect x="2" y="2" width="2" height="2" fill="#f5ebd6" />
            <rect x="18" y="2" width="2" height="2" fill="#f5ebd6" />
            <rect x="2" y="18" width="2" height="2" fill="#f5ebd6" />
            <rect x="18" y="18" width="2" height="2" fill="#f5ebd6" />
            <rect x="2" y="2" width="18" height="18" fill="#1b2029" />

            <rect x="3" y="3" width="7" height="7" fill="#4f9448" />
            <rect x="4" y="4" width="3" height="3" fill="#f9b7d2" />
            <rect x="7" y="6" width="2" height="2" fill="#ffdceb" />

            <rect x="12" y="3" width="7" height="7" fill="#3278a8" />
            <rect x="14" y="4" width="3" height="3" fill="#f5c64f" />
            <rect x="13" y="7" width="4" height="2" fill="#72b543" />

            <rect x="3" y="12" width="7" height="7" fill="#b8652a" />
            <rect x="5" y="14" width="3" height="3" fill="#f08f3c" />
            <rect x="4" y="13" width="2" height="2" fill="#f7b54a" />

            <rect x="12" y="12" width="7" height="7" fill="#9bcfe8" />
            <rect x="14" y="14" width="3" height="3" fill="#ffffff" />
            <rect x="15" y="13" width="1" height="5" fill="#e2f6ff" />
            <rect x="13" y="15" width="5" height="1" fill="#e2f6ff" />

            <rect x="9" y="9" width="4" height="4" fill="#14181f" />
            <rect x="10" y="10" width="2" height="2" fill="#e5c16c" />
          </svg>

          <h1 className="text-balance text-2xl font-bold tracking-wide text-[#f7f0df] drop-shadow-[0_4px_0_#0b0d11] sm:text-4xl">
            FOUR SEASONS WORLD
          </h1>
        </div>

        <p className="mt-1.5 text-xs text-[#dfd6c3] drop-shadow-[0_2px_0_#0b0d11] sm:mt-2 sm:text-sm">
          Chọn nhân vật đồng hành và thế giới khởi đầu của bạn
        </p>

        {/* Male / Female Hero Selection Panel */}
        <section
          aria-label="Chọn nhân vật nam hoặc nữ"
          className="mt-3 w-full max-w-xl sm:mt-4"
        >
          <div className="grid grid-cols-2 gap-2.5 sm:gap-4">
            {CHARACTER_OPTIONS.map((char) => {
              const active = selectedGender === char.id;
              const imgFailed = Boolean(failedImages[char.id]);
              return (
                <button
                  key={char.id}
                  type="button"
                  data-gender-select={char.id}
                  aria-pressed={active}
                  onClick={() => onSelectGender(char.id)}
                  className={`pixel-btn group relative flex cursor-pointer flex-col overflow-hidden p-1.5 text-left transition-transform duration-150 sm:p-2 ${
                    active
                      ? 'bg-[#212836] ring-2 ring-[#ffd859]/65'
                      : 'bg-[#161a22]/95 opacity-85 hover:opacity-100'
                  }`}
                  style={{
                    borderColor: active ? '#ffd859' : '#6d6659',
                  }}
                >
                  {/* Portrait Showcase Frame */}
                  <div
                    className="relative h-40 w-full overflow-hidden border border-[#0b0d11] sm:h-60"
                    style={{ background: char.backdrop }}
                  >
                    {!imgFailed ? (
                      <img
                        src={char.portraitUrl}
                        alt={char.portraitAlt}
                        referrerPolicy="no-referrer"
                        onError={() =>
                          setFailedImages((prev) => ({ ...prev, [char.id]: true }))
                        }
                        className={`h-full w-full object-cover object-top transition-transform duration-200 ${
                          active ? 'scale-[1.03]' : 'group-hover:scale-[1.02]'
                        }`}
                      />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center">
                        <HeroPixelPreview gender={char.id} active={active} />
                      </div>
                    )}

                    {/* Subtle lower contrast scrim for legibility */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-x-0 bottom-0 h-20"
                      style={{
                        background:
                          'linear-gradient(to top, rgba(11, 13, 19, 0.92) 0%, rgba(11, 13, 19, 0.35) 60%, transparent 100%)',
                      }}
                    />

                    {/* Live Animated In-Game Pixel Sprite Inset */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute right-1.5 bottom-1.5 flex items-end justify-center border border-[#494238] bg-[#14181f]/85 px-1 pt-0.5 sm:right-2 sm:bottom-2"
                    >
                      <HeroPixelPreview gender={char.id} active={active} />
                    </div>
                  </div>

                  {/* Clean Metadata Caption (No Pills) */}
                  <div className="mt-1.5 flex flex-col gap-0.5 px-1 pb-0.5 sm:mt-2">
                    <div className="flex items-baseline justify-between gap-1.5">
                      <span className="text-sm font-bold tracking-wide text-[#f7f0df] sm:hidden">
                        {char.label}
                      </span>
                      <span className="hidden truncate text-base font-bold tracking-wide text-[#f7f0df] sm:inline">
                        {char.label} · {char.roleTitle}
                      </span>
                      <span
                        className="font-pixel-mono shrink-0 text-[10px] font-bold sm:text-[11px]"
                        style={{ color: active ? '#ffd859' : '#8d8575' }}
                      >
                        {active ? 'ĐÃ CHỌN' : 'CHỌN'}
                      </span>
                    </div>
                    <span className="hidden truncate text-xs text-[#cfc6b4] sm:block">
                      {char.traitLine}
                    </span>
                    <span className="truncate text-[11px] text-[#cfc6b4] sm:hidden">
                      {char.roleTitle}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Compact 4-Season Selector */}
        <div
          role="group"
          aria-label="Chọn thế giới mùa"
          className="mt-3 grid w-full max-w-xl grid-cols-4 gap-1.5 sm:mt-4 sm:gap-2.5"
        >
          {WORLD_ORDER.map((worldId) => {
            const meta = WORLD_META[worldId];
            const active = selectedWorld === worldId;
            return (
              <button
                key={worldId}
                type="button"
                data-world-select={worldId}
                aria-pressed={active}
                onClick={() => onSelectWorld(worldId)}
                className={`pixel-btn flex min-h-[42px] cursor-pointer items-center justify-center px-2 py-1.5 text-center transition-colors sm:min-h-[46px] sm:px-3 ${
                  active
                    ? 'bg-[#2a3140] text-[#f7f0df]'
                    : 'bg-[#171b22]/90 text-[#b5ac9a] hover:bg-[#232934] hover:text-[#f5ebd6]'
                }`}
                style={{
                  borderColor: active ? meta.accent : '#6d6659',
                }}
              >
                <span className="flex items-center gap-1.5 whitespace-nowrap text-xs font-bold tracking-wide sm:text-sm">
                  <span
                    aria-hidden="true"
                    className="inline-block h-2.5 w-2.5 shrink-0 border border-[#0b0d11]"
                    style={{ backgroundColor: meta.accent }}
                  />
                  {meta.shortName}
                </span>
              </button>
            );
          })}
        </div>

        <p className="mt-1.5 text-[11px] text-[#dfd6c3] drop-shadow-[0_2px_0_#0b0d11] sm:mt-2 sm:text-xs">
          {activeCharacter.label} ({activeCharacter.roleTitle}) · {WORLD_META[selectedWorld].name}
        </p>

        <div className="mt-3 flex flex-col items-center sm:mt-4">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="pixel-btn min-h-[46px] cursor-pointer whitespace-nowrap bg-[#d98736] px-10 py-2.5 text-base font-bold tracking-wider text-[#14181f] hover:bg-[#e89b48] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#f5ebd6] sm:min-h-[48px] sm:px-12"
          >
            BẮT ĐẦU
          </button>
        </div>
      </main>

      <p className="mt-2 text-center text-[11px] tracking-wide text-[#d9d0be] drop-shadow-[0_2px_0_#0b0d11] sm:text-xs">
        WASD di chuyển · Space / Click đánh · 1–4 kỹ năng · K bộ sưu tập · E qua cửa giao mùa · P tạm dừng
      </p>
    </div>
  );
};
