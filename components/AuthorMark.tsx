import { useId } from "react";

/** `flat` uses a plain gold colour instead of a gradient (for the printed header). */
export function AuthorMark({
  size = 44,
  flat = false,
}: {
  size?: number;
  flat?: boolean;
}) {
  const gold = `gold${useId().replace(/:/g, "")}`;
  const goldPaint = flat ? "#B08A3E" : `url(#${gold})`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      role="img"
      aria-label="IO"
      className="shrink-0"
    >
      {!flat && (
        <defs>
          <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#E6C77A" />
            <stop offset=".5" stopColor="#B08A3E" />
            <stop offset="1" stopColor="#8A6A28" />
          </linearGradient>
        </defs>
      )}
      <rect
        x="3"
        y="3"
        width="42"
        height="42"
        rx="12"
        fill="none"
        stroke={goldPaint}
        strokeWidth="1.6"
      />
      <rect
        x="5.5"
        y="5.5"
        width="37"
        height="37"
        rx="9.5"
        fill="none"
        stroke="#B08A3E"
        strokeOpacity=".35"
        strokeWidth=".6"
      />
      <rect
        x="12.7"
        y="14.7"
        width="4.2"
        height="18.6"
        rx="2.1"
        fill={goldPaint}
      />
      <circle
        cx="28.2"
        cy="24"
        r="7.2"
        fill="none"
        stroke={goldPaint}
        strokeWidth="4.2"
      />
    </svg>
  );
}
