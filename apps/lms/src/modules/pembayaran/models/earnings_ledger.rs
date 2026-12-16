use laravel::model::model;
use laravel::time::Timestamp;

#[model(table = "earnings_ledger")]
pub struct EarningsLedger {
    pub id: u64,
    pub transaction_id: u64,
    pub mentor_id: u64,
    pub gross: i64,
    pub platform_fee_percent: f64,
    pub net: i64,
    pub settled_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}
