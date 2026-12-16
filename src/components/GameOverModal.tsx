import type { FC } from 'react';
import { WORLD_META } from '../game/constants';
import type { HudSnapshot } from '../game/types';

interface GameOverModalProps {
  hud: HudSnapshot;
  onRespawn: () => void;
  onResetProgress: () => void;
  onReturnToTitle: () => void;
}

export const GameOverModal: FC<GameOverModalProps> = ({
  hud,
  onRespawn,
  onResetProgress,
  onReturnToTitle,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0d11]/80 p-4"
    >
      <div className="pixel-panel w-full max-w-sm p-6 text-center">
        <h2
          id="gameover-title"
          className="text-2xl font-bold tracking-wider text-[#ff6b7a]"
        >
          GỤC NGÃ
        </h2>
        <p className="mt-1 text-xs text-[#cfc6b4]">
          {WORLD_META[hud.worldId].name} · Cấp {hud.level} ({hud.evolutionLabel})
        </p>

        <div className="mt-5 grid grid-cols-2 gap-2.5 border border-[#454a57] bg-[#161a22] p-3 text-left">
          <div>
            <div className="text-[11px] text-[#9b9382]">Điểm sức mạnh</div>
            <div className="font-pixel-mono text-lg font-bold text-[#7cf29c]">
              {hud.powerPoints}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-[#9b9382]">Quái đã hạ</div>
            <div className="font-pixel-mono text-lg font-bold text-[#f5ebd6]">
              {hud.kills}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onRespawn}
            className="pixel-btn min-h-[44px] w-full cursor-pointer whitespace-nowrap bg-[#d98736] px-4 py-2.5 text-sm font-bold tracking-wide text-[#14181f] hover:bg-[#e89b48]"
          >
            Hồi sinh &amp; Tiếp tục
          </button>
          <button
            type="button"
            onClick={onResetProgress}
            className="pixel-btn min-h-[44px] w-full cursor-pointer whitespace-nowrap bg-[#232934] px-4 py-2.5 text-sm font-semibold text-[#f5ebd6] hover:bg-[#313948]"
          >
            Chơi mới từ Cấp 1
          </button>
          <button
            type="button"
            onClick={onReturnToTitle}
            className="pixel-btn min-h-[44px] w-full cursor-pointer whitespace-nowrap bg-[#1e232c] px-4 py-2.5 text-sm font-semibold text-[#cfc6b4] hover:bg-[#2b323f]"
          >
            Màn hình chính
          </button>
        </div>
      </div>
    </div>
  );
};
