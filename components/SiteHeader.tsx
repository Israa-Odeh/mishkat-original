import Link from "next/link";
import { AuthorMark } from "@/components/AuthorMark";
import { Logo } from "@/components/Logo";

const CONTACT_EMAIL = "israa.k.odeh@gmail.com";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-gold/30 bg-sand print:hidden">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3 md:px-5">
        <Link
          href="/"
          className="flex items-center gap-3"
          aria-label="العودة إلى الصفحة الرئيسية"
        >
          <Logo />
          <span className="font-display text-xl font-bold text-forest md:text-2xl">
            مِشكاة
          </span>
        </Link>

        <a
          href={`mailto:${CONTACT_EMAIL}`}
          className="flex items-center gap-3 transition hover:opacity-80"
          aria-label="مراسلة المهندسة إسراء عودة عبر البريد الإلكتروني"
          title={CONTACT_EMAIL}
        >
          <p className="hidden font-display text-sm font-bold text-forest sm:block md:text-base">
            إعداد وتنفيذ: المهندسة إسراء عودة
          </p>
          <AuthorMark size={36} />
        </a>
      </div>
    </header>
  );
}
