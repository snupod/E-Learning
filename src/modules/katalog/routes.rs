//! Rute HTTP modul katalog. Belum terdaftar ke grup rute mana pun; integrator
//! mendaftarkannya (lihat CATATAN) dan wajib memasang guard peran
//! mentor/admin dari modul identitas pada rute mentor/admin sebelum aktif.
//! Param `{course}`/`{section}` dst. adalah id numerik (u64), slug khusus
//! memakai `{slug}` agar handler publik tetap bisa memakai Params.

use laravel::auth::Authenticate;
use laravel::routing::Router;

use crate::http::middleware::{PeranMinimum, require_role};

use super::handlers::{
    articles, categories, coupons, course_submissions, courses, lecture_quizzes, lectures, sections,
};

pub fn routes(route: &mut Router) {
    // Publik
    route.get("/categories", categories::index);
    route.get("/articles", articles::index);
    route.get("/articles/{slug}", articles::show);
    route.get("/courses", courses::index);
    route.get("/courses/{slug}", courses::show);
    route.get("/courses/{slug}/lectures/{lecture}/preview", courses::preview);

    // Mentor (wajib masuk; guard peran halus tetap di handler/policy, lihat CATATAN integrasi)
    route
        .middleware((Authenticate, require_role(PeranMinimum::Mentor)))
        .group(|route| {
            // Mentor: kursus
            route.get("/mentor/courses", courses::mentor_index);
            route.post("/mentor/courses", courses::store);
            route.get("/mentor/courses/{course}", courses::show_mentor);
            route.patch("/mentor/courses/{course}", courses::update);
            route.delete("/mentor/courses/{course}", courses::destroy);
            route.put(
                "/mentor/courses/{course}/certificate-template",
                courses::certificate_template_put,
            );
            route.delete(
                "/mentor/courses/{course}/certificate-template",
                courses::certificate_template_delete,
            );
            route.get("/mentor/courses/{course}/completeness", courses::completeness);
            route.get("/mentor/courses/{course}/messages", courses::messages_show);
            route.patch("/mentor/courses/{course}/messages", courses::messages_update);

            // Mentor: transisi status (sub-resource course_submissions)
            route.post("/mentor/courses/{course}/submit", course_submissions::submit);
            route.post("/mentor/courses/{course}/unpublish", course_submissions::unpublish);
            route.post("/mentor/courses/{course}/archive", course_submissions::archive);
            route.post("/mentor/courses/{course}/unarchive", course_submissions::unarchive);
            route.post("/mentor/courses/{course}/duplicate", course_submissions::duplicate);

            // Mentor: kurikulum
            route.post("/mentor/courses/{course}/sections", sections::store);
            route.patch("/mentor/courses/sections/{section}", sections::update);
            route.delete("/mentor/courses/sections/{section}", sections::destroy);
            route.post(
                "/mentor/courses/sections/{section}/subsections",
                sections::subsections_store,
            );
            route.patch("/mentor/courses/subsections/{subsection}", sections::subsections_update);
            route.delete(
                "/mentor/courses/subsections/{subsection}",
                sections::subsections_destroy,
            );
            route.post("/mentor/courses/sections/{section}/lectures", lectures::store);
            route.patch("/mentor/courses/lectures/{lecture}", lectures::update);
            route.delete("/mentor/courses/lectures/{lecture}", lectures::destroy);
            route.post("/mentor/courses/lectures/{lecture}/quiz", lecture_quizzes::store);
            route.get("/mentor/courses/lectures/{lecture}/quiz", lecture_quizzes::show);

            // Mentor: kupon
            route.get("/mentor/coupons", coupons::mentor_index);
            route.post("/mentor/coupons", coupons::mentor_store);
            route.patch("/mentor/coupons/{coupon}", coupons::mentor_update);
            route.delete("/mentor/coupons/{coupon}", coupons::mentor_destroy);
        });

    // Admin (wajib masuk; guard peran halus tetap di handler/policy, lihat CATATAN integrasi)
    route
        .middleware((Authenticate, require_role(PeranMinimum::Admin)))
        .group(|route| {
            // Admin: kategori
            route.post("/admin/categories", categories::store);
            route.patch("/admin/categories/{category}", categories::update);
            route.delete("/admin/categories/{category}", categories::destroy);

            // Admin: kursus
            route.get("/admin/courses", courses::admin_index);
            route.post("/admin/courses/{course}/approve", course_submissions::approve);
            route.post("/admin/courses/{course}/reject", course_submissions::reject);
            route.post("/admin/courses/{course}/featured", course_submissions::featured);

            // Admin: kupon
            route.get("/admin/coupons", coupons::admin_index);
            route.post("/admin/coupons", coupons::admin_store);
            route.patch("/admin/coupons/{coupon}", coupons::admin_update);
            route.delete("/admin/coupons/{coupon}", coupons::admin_destroy);
        });

    // Penulis (wajib masuk): artikel; admin tetap diterima guard `Penulis`.
    route
        .middleware((Authenticate, require_role(PeranMinimum::Penulis)))
        .group(|route| {
            route.get("/admin/articles", articles::admin_index);
            route.get("/admin/articles/by-slug/{slug}", articles::admin_show_slug);
            route.get("/admin/articles/{article}", articles::admin_show);
            route.post("/admin/articles", articles::store);
            route.patch("/admin/articles/{article}", articles::update);
            route.delete("/admin/articles/{article}", articles::destroy);
        });
}
