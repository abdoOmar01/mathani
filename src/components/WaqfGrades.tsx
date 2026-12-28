import { GRADE_RANK } from "@/lib/waqf";

/** al-Ashmuni's grades for a place: his first, then any other, and «بتفصيل» when the grade is not for every reading. */
export function WaqfGrades({ grades, conditional }: { grades: string[]; conditional: boolean }) {
  if (!grades.length) return <span className="text-xs text-muted">ذكره ولم يصرّح بمرتبته</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {grades.map((g, i) => (
        <span key={g} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-xs text-muted">أو</span>}
          <span className="waqf-grade" data-rank={GRADE_RANK[g]}>
            {g}
          </span>
        </span>
      ))}
      {conditional && <span className="text-xs text-muted">بتفصيل</span>}
    </span>
  );
}
