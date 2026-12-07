import { useId } from "react";

/** rays of light, as [x1, y1, x2, y2]; FLAT_RAYS are the same rays already cut at the arch edge. */
const RAYS = [
  [26.61, 38.87, 12.23, 31.86],
  [27.54, 37.49, 19.37, 30.12],
  [28.82, 36.41, 20.34, 22.84],
  [30.35, 35.73, 27.31, 25.16],
  [32, 35.5, 32, 19.5],
  [33.65, 35.73, 36.69, 25.16],
  [35.18, 36.41, 43.66, 22.84],
  [36.46, 37.49, 44.63, 30.12],
  [37.39, 38.87, 51.77, 31.86],
];
const FLAT_RAYS = [
  [26.61, 38.87, 19, 35.16],
  [27.54, 37.49, 19.37, 30.12],
  [28.82, 36.41, 20.93, 23.78],
  [30.35, 35.73, 27.31, 25.16],
  [32, 35.5, 32, 19.5],
  [33.65, 35.73, 36.69, 25.16],
  [35.18, 36.41, 43.07, 23.78],
  [36.46, 37.49, 44.63, 30.12],
  [37.39, 38.87, 45, 35.16],
];

/**
 * `flat` draws the logo with plain colours only (no gradients, no clip paths).
 * Used in the printed header, so it never depends on the browser resolving
 * `url(#id)` references while printing.
 */
export function Logo({
  size = 44,
  flat = false,
}: {
  size?: number;
  flat?: boolean;
}) {
  const u = useId().replace(/:/g, "");
  const gold = `gold${u}`,
    bg = `bg${u}`,
    pg = `pg${u}`,
    arch = `arch${u}`;
  const archPath =
    "M19 55V31.5C19 23 25.5 17 32 12.2C38.5 17 45 23 45 31.5V55Z";
  const FLAT_BG = "#123D33";
  const FLAT_GOLD = "#B08A3E";
  const FLAT_PAGE = "#F2EAD3";
  const bgFill = flat ? FLAT_BG : `url(#${bg})`;
  const goldPaint = flat ? FLAT_GOLD : `url(#${gold})`;
  const pagePaint = flat ? FLAT_PAGE : `url(#${pg})`;
  const rays = flat ? FLAT_RAYS : RAYS;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label="شعار التطبيق"
      className="shrink-0"
    >
      {!flat && (
        <defs>
          <linearGradient id={gold} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#E6C77A" />
            <stop offset=".5" stopColor="#B08A3E" />
            <stop offset="1" stopColor="#8A6A28" />
          </linearGradient>
          <radialGradient id={bg} cx=".5" cy=".3" r=".9">
            <stop offset="0" stopColor="#1D6050" />
            <stop offset="1" stopColor="#0C2E26" />
          </radialGradient>
          <linearGradient id={pg} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FBF6E8" />
            <stop offset="1" stopColor="#E4D8BC" />
          </linearGradient>
          <clipPath id={arch}>
            <path d={archPath} />
          </clipPath>
        </defs>
      )}

      <rect width="64" height="64" rx="16" fill={bgFill} />
      <rect
        x="2.5"
        y="2.5"
        width="59"
        height="59"
        rx="13.5"
        fill="none"
        stroke={goldPaint}
        strokeWidth="1.2"
      />
      <rect
        x="5"
        y="5"
        width="54"
        height="54"
        rx="11.5"
        fill="none"
        stroke="#B08A3E"
        strokeOpacity=".35"
        strokeWidth=".6"
      />

      {/* المحراب */}
      <path
        d="M16 55V31C16 21 24 14 32 8C40 14 48 21 48 31V55Z"
        fill="#0C2E26"
        fillOpacity=".55"
        stroke={goldPaint}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path
        d={archPath}
        fill="none"
        stroke="#B08A3E"
        strokeOpacity=".5"
        strokeWidth=".7"
      />

      {/* أشعة النور */}
      <g
        clipPath={flat ? undefined : `url(#${arch})`}
        stroke="#C9A24D"
        strokeWidth="1.1"
        strokeLinecap="round"
        strokeOpacity=".9"
      >
        {rays.map(([x1, y1, x2, y2]) => (
          <line key={`${x1}-${y1}`} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
      </g>
      <circle cx="32" cy="17.5" r="1.4" fill={goldPaint} />

      {/* المصحف */}
      <path
        d="M32 53C28 50.2 22.5 49.6 19 50.6V40.2C22.5 39.2 28 39.8 32 42.6Z"
        fill={pagePaint}
      />
      <path
        d="M32 53C36 50.2 41.5 49.6 45 50.6V40.2C41.5 39.2 36 39.8 32 42.6Z"
        fill="#E4D8BC"
      />
      <path d="M32 42.6V53" stroke="#B08A3E" strokeWidth="1" />
      <path
        d="M19 52C22.5 51 28 51.6 32 54.4C36 51.6 41.5 51 45 52"
        fill="none"
        stroke={goldPaint}
        strokeWidth="1"
        strokeLinecap="round"
      />
      <g
        stroke="#B08A3E"
        strokeOpacity=".6"
        strokeWidth=".55"
        strokeLinecap="round"
        fill="none"
      >
        <path d="M21.5 43.6c2.6-.5 5-.2 7 1M21.5 46c2.6-.5 5-.2 7 1" />
        <path d="M42.5 43.6c-2.6-.5-5-.2-7 1M42.5 46c-2.6-.5-5-.2-7 1" />
      </g>
    </svg>
  );
}
