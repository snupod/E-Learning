/** Exact set matching, including rejection of partial or duplicate selections. */
export function matchesAssignmentAnswer(
  question: {
    correctIndex?: number;
    multi?: boolean;
    correctIndexes?: number[];
  },
  answer: number | number[] | undefined,
): boolean {
  if (question.multi ? !Array.isArray(answer) : typeof answer !== 'number')
    return false;
  const expected = question.multi
    ? (question.correctIndexes ?? [])
    : [question.correctIndex ?? -1];
  const selected = Array.isArray(answer)
    ? answer
    : answer === undefined
      ? []
      : [answer];
  return (
    expected.length > 0 &&
    selected.length === expected.length &&
    new Set(selected).size === selected.length &&
    selected.every((index) => expected.includes(index))
  );
}
