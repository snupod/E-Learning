//! Model ORM modul pengaturan untuk tabel miliknya (`pages`, `audit_logs`, `contact_messages`).

pub mod audit_log;
pub mod contact_message;
pub mod page;

pub use audit_log::{AuditLog, AuditLogFactory};
pub use contact_message::{ContactMessage, ContactMessageFactory};
pub use page::{Page, PageFactory};
