// Taiwanese academic year N (ROC) runs Aug of (N + 1911) through Jul of the
// following year: semester 1 is Aug–Jan, semester 2 is Feb–Jul.
export function getSemesterFromDate(date = new Date()) {
  const month = date.getMonth() + 1;
  const isSecondSemester = month >= 2 && month <= 7;
  const academicStartYear =
    month >= 8 ? date.getFullYear() : date.getFullYear() - 1;

  return {
    year: academicStartYear - 1911,
    sem: isSecondSemester ? 2 : 1,
  };
}
