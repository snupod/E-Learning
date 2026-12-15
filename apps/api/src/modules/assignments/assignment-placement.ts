/** Only tasks explicitly attached to a chapter or unit belong to the learner curriculum. */
export const placedAssignmentFilter = {
  $or: [
    { subSectionId: { $type: 'string' as const, $ne: '' } },
    { sectionId: { $type: 'string' as const, $ne: '' } },
  ],
};
export function isAssignmentPlaced(a: {
  subSectionId?: string;
  sectionId?: string;
}): boolean {
  return Boolean(a.subSectionId || a.sectionId);
}
