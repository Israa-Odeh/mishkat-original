export type AlertType = "success" | "warning" | "error" | "info";

/** Marks are drawn as SVG (not text glyphs) so they are centred in the circle on every device and font. */
const MARKS: Record<AlertType, React.ReactNode> = {
  success: <path d="M3 6.4l2.2 2.2L9 4" />,
  warning: (
    <>
      <path d="M6 2.8v4" />
      <circle cx="6" cy="9" r=".5" />
    </>
  ),
  error: <path d="M3.4 3.4l5.2 5.2M8.6 3.4l-5.2 5.2" />,
  info: (
    <>
      <circle cx="6" cy="3" r=".5" />
      <path d="M6 5.2v4" />
    </>
  ),
};

const STYLES: Record<AlertType, { box: string; icon: string; label: string }> =
  {
    success: {
      box: "border-emerald bg-emerald/10 text-forest",
      icon: "bg-emerald",
      label: "نجاح",
    },
    warning: {
      box: "border-gold bg-gold/15 text-ink",
      icon: "bg-gold",
      label: "تنبيه",
    },
    error: {
      box: "border-red-700 bg-red-50 text-red-900",
      icon: "bg-red-700",
      label: "خطأ",
    },
    info: {
      box: "border-sky-700 bg-sky-50 text-sky-950",
      icon: "bg-sky-700",
      label: "معلومة",
    },
  };

export function Alert({
  type,
  children,
}: {
  type: AlertType;
  children: React.ReactNode;
}) {
  const style = STYLES[type];
  return (
    <div
      role={type === "error" || type === "warning" ? "alert" : "status"}
      className={`flex items-start gap-3 rounded-xl border-2 p-4 ${style.box}`}
    >
      <span
        aria-hidden="true"
        className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${style.icon}`}
      >
        <svg
          viewBox="0 0 12 12"
          className="h-4 w-4"
          fill="#fff"
          stroke="#fff"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          {MARKS[type]}
        </svg>
      </span>
      <p className="leading-7">
        <span className="font-bold">{style.label}: </span>
        {children}
      </p>
    </div>
  );
}
