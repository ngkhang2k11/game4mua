import { useRef, useState, type FC, type PointerEvent } from 'react';

interface TouchDpadProps {
  onVectorChange: (x: number, y: number) => void;
}

const PAD_RADIUS = 52;
const KNOB_MAX_TRAVEL = 30;
const DEAD_ZONE = 8;

export const TouchDpad: FC<TouchDpadProps> = ({ onVectorChange }) => {
  const padRef = useRef<HTMLDivElement>(null);
  const activePointerId = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState({ x: 0, y: 0 });
  const [isActive, setIsActive] = useState(false);

  const updateFromClientPos = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;

    const dx = clientX - cx;
    const dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist < DEAD_ZONE) {
      setKnobOffset({ x: dx * 0.5, y: dy * 0.5 });
      onVectorChange(0, 0);
      return;
    }

    const clampedDist = Math.min(dist, KNOB_MAX_TRAVEL);
    const nx = dx / dist;
    const ny = dy / dist;

    setKnobOffset({
      x: Math.round(nx * clampedDist),
      y: Math.round(ny * clampedDist),
    });

    // Snap cleanly to 8-directional vector for crisp pixel movement
    const angle = Math.atan2(ny, nx);
    const sector = Math.round(angle / (Math.PI / 4));
    const snappedAngle = sector * (Math.PI / 4);
    const sx = Math.abs(Math.cos(snappedAngle)) < 0.2 ? 0 : Math.sign(Math.cos(snappedAngle));
    const sy = Math.abs(Math.sin(snappedAngle)) < 0.2 ? 0 : Math.sign(Math.sin(snappedAngle));
    onVectorChange(sx, sy);
  };

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    activePointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsActive(true);
    updateFromClientPos(e.clientX, e.clientY);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    e.preventDefault();
    updateFromClientPos(e.clientX, e.clientY);
  };

  const resetStick = (e: PointerEvent<HTMLDivElement>) => {
    if (activePointerId.current !== e.pointerId) return;
    activePointerId.current = null;
    setIsActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onVectorChange(0, 0);
  };

  return (
    <div
      ref={padRef}
      role="group"
      aria-label="Cần điều khiển 8 hướng"
      data-testid="touch-dpad"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={resetStick}
      onPointerCancel={resetStick}
      style={{ width: PAD_RADIUS * 2, height: PAD_RADIUS * 2 }}
      className="pointer-events-auto relative flex touch-none items-center justify-center border-2 border-[#cfc6b4]/80 bg-[#14181f]/80 shadow-[inset_0_0_0_2px_#2f343f,0_4px_0_#0b0d11]"
    >
      {/* 4 cardinal pixel guide ticks */}
      <span className="pointer-events-none absolute top-1.5 h-2 w-2 bg-[#8f8470]" />
      <span className="pointer-events-none absolute bottom-1.5 h-2 w-2 bg-[#8f8470]" />
      <span className="pointer-events-none absolute left-1.5 h-2 w-2 bg-[#8f8470]" />
      <span className="pointer-events-none absolute right-1.5 h-2 w-2 bg-[#8f8470]" />

      {/* Movable pixel thumb knob */}
      <div
        style={{
          transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
        }}
        className={`pointer-events-none h-10 w-10 border-2 transition-colors duration-75 ${
          isActive
            ? 'border-[#f5ebd6] bg-[#d98736]'
            : 'border-[#cfc6b4] bg-[#363d4a]'
        } shadow-[inset_0_-2px_0_rgba(0,0,0,0.4)]`}
      />
    </div>
  );
};
