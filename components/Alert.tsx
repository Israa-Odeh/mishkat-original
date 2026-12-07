export type AlertType = "success" | "warning" | "error" | "info";

const STYLES: Record<
  AlertType,
  { box: string; icon: string; mark: string; label: string }
> = {
  success: {
    box: "border-emerald bg-emerald/10 text-forest",
    icon: "bg-emerald",
    mark: "✓",
    label: "نجاح",
  },
  warning: {
    box: "border-gold bg-gold/15 text-ink",
    icon: "bg-gold",
    mark: "!",
    label: "تنبيه",
  },
  error: {
    box: "border-red-700 bg-red-50 text-red-900",
    icon: "bg-red-700",
    mark: "✕",
    label: "خطأ",
  },
  info: {
    box: "border-sky-700 bg-sky-50 text-sky-950",
    icon: "bg-sky-700",
    mark: "i",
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
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${style.icon}`}
      >
        {style.mark}
      </span>
      <p className="leading-7">
        <span className="font-bold">{style.label}: </span>
        {children}
      </p>
    </div>
  );
}
