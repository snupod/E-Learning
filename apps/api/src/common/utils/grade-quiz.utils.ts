import type { LectureQuiz } from '../../modules/courses/curriculum.schema.js';

export interface GradeResult {
  total: number;
  correct: number;
  score: number;
  passed: boolean;
  /** True bila ada soal esai → skor otomatis hanya bagian MCQ, perlu penilaian instructor. */
  hasEssay: boolean;
  mcqTotal: number;
}

/** Jawaban per pertanyaan: indeks angka untuk MCQ, teks untuk esai. */
export type QuizAnswer = number | string;

/**
 * Penilaian otomatis hanya untuk soal MCQ (jawaban indeks vs answerIndex).
 * Soal esai dilewati — attempt berstatus 'pending' sampai instructor menilai.
 * Skor otomatis = persentase benar dari soal MCQ saja.
 */
export function gradeQuiz(
  quiz: LectureQuiz,
  answers: QuizAnswer[],
): GradeResult {
  const questions = quiz.questions;
  let mcqTotal = 0;
  let correct = 0;
  let hasEssay = false;
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    if (q.type === 'essay') {
      hasEssay = true;
      continue;
    }
    mcqTotal++;
    if (typeof answers[i] === 'number' && answers[i] === q.answerIndex)
      correct++;
  }
  const total = questions.length;
  const score = mcqTotal === 0 ? 0 : Math.round((correct / mcqTotal) * 100);
  return {
    total,
    correct,
    score,
    hasEssay,
    mcqTotal,
    passed: !hasEssay && mcqTotal > 0 && score >= quiz.passScore,
  };
}
