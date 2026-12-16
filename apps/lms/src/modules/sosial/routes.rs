//! Rute HTTP modul sosial sesuai kontrak lama, terdaftar di grup api
//! (`src/routes/api.rs`); rute stream SSE ikut bersesi lewat middleware
//! sesi grup api (lihat CATATAN/2026-12-16-integrasi-batch2.md).
//! Param `{course}`/`{thread}` dst. adalah id numerik (u64).

use laravel::auth::Authenticate;
use laravel::routing::Router;

use crate::http::middleware::{PeranMinimum, require_role};

use super::handlers::{diskusi, notifikasi, pengumuman, ulasan};

pub fn routes(route: &mut Router) {
    // Publik: ulasan per course tanpa masuk.
    route.get("/reviews/course/{course}", ulasan::index_course);

    route.middleware(Authenticate).group(|route| {
        // Diskusi (mentor/admin khusus antrian belum dijawab ditegakkan actions)
        route
            .get("/discussions/mentor/unanswered", diskusi::mentor_unanswered)
            .middleware(require_role(PeranMinimum::Mentor));
        route
            .get("/discussions/mentor/unanswered-count", diskusi::mentor_unanswered_count)
            .middleware(require_role(PeranMinimum::Mentor));
        route.get("/discussions/course/{course}", diskusi::index);
        route.post("/discussions/course/{course}", diskusi::store);
        route.post("/discussions/thread/{thread}/replies", diskusi::store_reply);
        route.delete("/discussions/thread/{thread}", diskusi::destroy);
        route.delete("/discussions/thread/{thread}/replies/{reply}", diskusi::destroy_reply);

        // Ulasan
        route.post("/reviews", ulasan::upsert);
        route.get("/reviews/mine", ulasan::mine);
        route
            .get("/reviews/mentor", ulasan::mentor)
            .middleware(require_role(PeranMinimum::Mentor));
        route.delete("/reviews/{review}", ulasan::destroy);
        route
            .post("/reviews/{review}/reply", ulasan::reply_action)
            .middleware(require_role(PeranMinimum::Mentor));

        // Pengumuman mentor dan peserta
        route
            .post("/mentor/courses/{course}/announcements", pengumuman::store_mentor)
            .middleware(require_role(PeranMinimum::Mentor));
        route.get("/mentor/courses/{course}/announcements", pengumuman::index_mentor);
        route.get("/courses/{course}/announcements", pengumuman::index_student);

        // Notifikasi
        route.get("/notifications", notifikasi::index);
        route.get("/notifications/unread-count", notifikasi::unread_count);
        route.patch("/notifications/{notification}/read", notifikasi::mark_read);
        route.post("/notifications/read-all", notifikasi::mark_all_read);
        route.delete("/notifications/{notification}", notifikasi::destroy);
        route.get("/notifications/stream", notifikasi::stream);
    });
}
