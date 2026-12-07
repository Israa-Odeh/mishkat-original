export interface VersePoint {
  surah: string;
  ayah: number;
}

export interface VerseRange {
  start: VersePoint;
  end: VersePoint;
}

export interface PlanRow {
  meetingNumber: number;
  weekNumber: number;
  kind: "memorization" | "exam";
  memorization: VerseRange | null;
  pages: string | null;
  nearReview: VerseRange | null;
  remoteReview: VerseRange | null;
  examMaterial: string | null;
}

// null تعني "لم يُحسب بعد" (المحركات لم تُبنَ).
export interface PlanSummaryData {
  totalPages: number | null;
  meetingsCount: number | null;
  examsCount: number | null;
}
