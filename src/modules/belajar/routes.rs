//! Rute HTTP modul belajar, terdaftar di grup api (`src/routes/api.rs`,
//! prefix `/api` mengikuti kontrak lama). Guard peran mentor/admin halus
//! belum dipasang — lihat CATATAN/2026-12-16-integrasi-batch2.md.

use laravel::auth::Authenticate;
use laravel::routing::Router;

use crate::http::middleware::{PeranMinimum, require_role};

use super::handlers::{assignments, certificates, enrollments, learning, mentor_assignments, notes, quiz_grading};

pub fn routes(route: &mut Router) {
    // Terdaftar (wajib masuk; guard peran halus tetap di handler/actions)
    route.middleware(Authenticate).group(|route| {
        // Enrollment & progres
        route.post("/enrollments", enrollments::enroll);
        route.get("/enrollments/me", enrollments::mine);
        route
            .get("/enrollments/mentor/participants", enrollments::mentor_participants)
            .middleware(require_role(PeranMinimum::Mentor));
        route.get("/enrollments/{course}", enrollments::show);
        route.post("/enrollments/{course}/progress", enrollments::mark_progress);
        route.post(
            "/enrollments/{course}/lectures/{lecture}/position",
            enrollments::save_position,
        );
        route.get("/enrollments/{course}/progress", enrollments::progress);

        // Pembelajaran & percobaan kuis
        route.get("/learning/{course}", learning::course);
        route.get("/learning/{course}/lectures/{lecture}", learning::lecture);
        route.post("/learning/{course}/lectures/{lecture}/quiz-attempt", learning::attempt);

        // Tugas siswa & rekap nilai
        route.get("/assignments/course/{course}", assignments::course);
        route.post("/assignments/{assignment}/submit", assignments::submit);
        route.get("/me/grades", assignments::grades);

        // Catatan pribadi
        route.get("/notes", notes::mine);
        route.put("/notes", notes::upsert);
        route.get("/notes/course/{course}", notes::course);

        // Sertifikat (pemilik)
        route.post("/certificates/issue", certificates::issue);
        route.get("/certificates/me", certificates::mine);

        // Mentor: tugas & penilaian esai kuis
        route.middleware(require_role(PeranMinimum::Mentor)).group(|route| {
            route.get("/mentor/courses/{course}/assignments", mentor_assignments::index);
            route.post("/mentor/courses/{course}/assignments", mentor_assignments::store);
            route.patch("/mentor/assignments/{assignment}", mentor_assignments::update);
            route.delete("/mentor/assignments/{assignment}", mentor_assignments::destroy);
            route.get(
                "/mentor/assignments/{assignment}/submissions",
                mentor_assignments::submissions,
            );
            route.post(
                "/mentor/assignments/{assignment}/submissions/{submission}/grade",
                mentor_assignments::grade,
            );
            route.get("/mentor/courses/{course}/quiz-grading", quiz_grading::index);
            route.get("/mentor/courses/{course}/quiz-stats", quiz_grading::stats);
            route.post(
                "/mentor/courses/{course}/quiz-grading/{attempt}/grade",
                quiz_grading::grade,
            );
        });

        // Admin
        route.middleware(require_role(PeranMinimum::Admin)).group(|route| {
            route.post("/admin/enrollments/grant", enrollments::grant);
            route.get("/certificates/admin/all", certificates::admin_all);
        });
    });

    // Publik: verifikasi sertifikat tanpa login
    route.get("/certificates/verify", certificates::verify);
}
