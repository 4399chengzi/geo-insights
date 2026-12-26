import type { ReactNode } from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface ProgressRingProps {
  /** 进度 0~1，按真实比例绘制 */
  value: number;
  /** 强调色 hex */
  color: string;
  /** 外径 px，默认 100 */
  size?: number;
  /** 环线宽 px，默认 8 */
  strokeWidth?: number;
  /** 环中心内容（分子/分母大数字 + 小字） */
  center?: ReactNode;
  ariaLabel: string;
  /** 首次绘制动画时长 ms，默认 500 */
  durationMs?: number;
}

const VIEW = 120;

export const ProgressRing = ({
  value,
  color,
  size = 100,
  strokeWidth = 8,
  center,
  ariaLabel,
  durationMs = 500,
}: ProgressRingProps) => {
  const reduceMotion = useReducedMotion();
  const clamped = Math.max(0, Math.min(1, value));
  const radius = (VIEW - strokeWidth * 2) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - clamped);

  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${ariaLabel}：${(clamped * 100).toFixed(2)}%`}
    >
      <svg
        viewBox={`0 0 ${VIEW} ${VIEW}`}
        className="h-full w-full"
        style={{ overflow: 'visible' }}
      >
        <circle
          cx={VIEW / 2}
          cy={VIEW / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          opacity={0.12}
        />
        {clamped > 0 && (
          <motion.circle
            cx={VIEW / 2}
            cy={VIEW / 2}
            r={radius}
            fill="none"
            stroke={color}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            transform={`rotate(-90 ${VIEW / 2} ${VIEW / 2})`}
            initial={reduceMotion ? false : { strokeDashoffset: circumference }}
            animate={{ strokeDashoffset: offset }}
            transition={reduceMotion ? { duration: 0 } : { duration: durationMs / 1000, ease: 'easeOut' }}
          />
        )}
      </svg>
      {center && (
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          {center}
        </div>
      )}
    </div>
  );
};

export default ProgressRing;
