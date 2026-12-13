import { AuthorMark } from "@/components/AuthorMark";
import { Logo } from "@/components/Logo";

export function PrintBrandHeader() {
  return (
    <div
      aria-hidden="true"
      className="hidden items-center justify-between border-b border-gold/60 pb-2 print:flex"
    >
      <div className="flex items-center gap-3">
        <Logo size={40} flat />
        <span className="font-display text-2xl font-bold text-forest">
          مِشكاة
        </span>
      </div>
      <div className="flex items-center gap-2">
        <span className="font-display text-sm font-bold text-forest">
          إعداد وتنفيذ: المهندسة إسراء عودة
        </span>
        <AuthorMark size={34} flat />
      </div>
    </div>
  );
}
