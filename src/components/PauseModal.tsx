import type { FC } from 'react';
import { WORLD_META } from '../game/constants';
import type { SeasonWorldId } from '../game/types';

interface PauseModalProps {
  worldId: SeasonWorldId;
  seed: number;
  onResume: () => void;
  onResetPosition: () => void;
  onReturnToTitle: () => void;
}

export const PauseModal: FC<PauseModalProps> = ({
  worldId,
  seed,
  onResume,
  onResetPosition,
  onReturnToTitle,
}) => {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#0b0d11]/75 p-4"
    >
      <div className="pixel-panel w-full max-w-xs p-6 text-center">
        <h2
          id="pause-title"
          className="text-2xl font-bold tracking-wider text-[#f5ebd6]"
        >
          TẠM DỪNG
        </h2>
        <p className="font-pixel-mono mt-1 text-xs text-[#b5ac9a]">
          {WORLD_META[worldId].name} · Seed {seed}
        </p>

        <div className="mt-6 flex flex-col gap-3">
          <button
            type="button"
            onClick={onResume}
            className="pixel-btn min-h-[44px] w-full cursor-pointer whitespace-nowrap bg-[#d98736] px-4 py-2.5 text-sm font-bold tracking-wide text-[#14181f] hover:bg-[#e89b48]"
          >
            Tiếp tục
          </button>
          <button
            type="button"
            onClick={onResetPosition}
            className="pixel-btn min-h-[44px] w-full cursor-pointer whitespace-nowrap bg-[#2b323f] px-4 py-2.5 text-sm font-semibold text-[#f5ebd6] hover:bg-[#374050]"
          >
            Về điểm xuất phát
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
