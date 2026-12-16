use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::time::Timestamp;

/// Catatan audit append-only. `actor_id` id aktor biasa tanpa constraint lintas modul;
/// `meta` dokumen JSON.
#[model]
pub struct AuditLog {
    pub id: u64,
    pub actor_id: Option<u64>,
    #[default]
    pub actor_role: String,
    pub action: String,
    pub target_type: Option<String>,
    pub target_id: Option<String>,
    #[default]
    pub meta: serde_json::Value,
    pub created_at: Timestamp,
}

#[factory(AuditLog)]
pub struct AuditLogFactory;

impl AuditLogFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<AuditLog> {
        let meta = serde_json::json!({});
        create!(AuditLog {
            actor_id: None::<u64>,
            actor_role: fake.word(),
            action: fake.word(),
            target_type: None::<String>,
            target_id: None::<String>,
            meta,
        })
    }
}
