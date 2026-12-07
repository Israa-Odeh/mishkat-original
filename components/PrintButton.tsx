"use client";

/**
 * Opens the browser print dialog. The same dialog saves a PDF ("Save as PDF"), so one mechanism serves both
 * buttons. While it is open the page title becomes the suggested file name, then it is restored.
 */
export function PrintButton({
  label,
  hint,
  documentTitle,
  className,
}: {
  label: string;
  hint?: string;
  documentTitle: string;
  className: string;
}) {
  const handleClick = () => {
    try {
      const original = document.title;
      document.title = documentTitle;
      window.addEventListener(
        "afterprint",
        () => {
          document.title = original;
        },
        { once: true },
      );
      window.print();
    } catch {
      // printing is unavailable here: leave the page as it is
    }
  };
  return (
    <button
      type="button"
      title={hint}
      onClick={handleClick}
      className={className}
    >
      {label}
    </button>
  );
}
