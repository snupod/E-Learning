//! Model ORM modul belajar untuk tabel miliknya.

mod assignment;
mod assignment_question;
mod assignment_submission;
mod certificate;
mod enrollment;
mod lecture_progress;
mod note;
mod quiz_attempt;

pub use assignment::{Assignment, AssignmentPolicy};
pub use assignment_question::AssignmentQuestion;
pub use assignment_submission::{AssignmentSubmission, AssignmentSubmissionPolicy};
pub use certificate::{Certificate, CertificatePolicy, MetaSertifikat, PosisiMeta, TemplateMeta};
pub use enrollment::{Enrollment, EnrollmentPolicy};
pub use lecture_progress::LectureProgress;
pub use note::{Note, NotePolicy};
pub use quiz_attempt::{QuizAttempt, QuizAttemptPolicy};
