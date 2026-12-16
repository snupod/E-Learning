//! Model ORM modul sosial untuk tabel miliknya.

mod diskusi;
mod notifikasi;
mod pengumuman;
mod ulasan;

pub use diskusi::{
    Discussion, DiscussionFactory, DiscussionPolicy, DiscussionReply, DiscussionReplyFactory, DiscussionReplyPolicy,
};
pub use notifikasi::{Notification, NotificationFactory, NotificationPolicy, RefNotifikasi};
pub use pengumuman::{Announcement, AnnouncementFactory, AnnouncementPolicy};
pub use ulasan::{Review, ReviewFactory, ReviewPolicy};
