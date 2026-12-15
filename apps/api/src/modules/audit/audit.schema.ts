import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

@Schema({
  collection: 'audit_logs',
  timestamps: { createdAt: true, updatedAt: false },
})
export class AuditLog {
  @Prop({ type: String, default: '' })
  actorId?: string;

  @Prop({ type: String, default: '' })
  actorRole?: string;

  @Prop({ type: String, required: true })
  action!: string;

  @Prop({ type: String, default: '' })
  targetType?: string;

  @Prop({ type: String, default: '' })
  targetId?: string;

  @Prop({ type: Object, default: {} })
  meta?: Record<string, unknown>;
}

export type AuditLogDocument = HydratedDocument<AuditLog, { createdAt: Date }>;
export const AuditLogSchema = SchemaFactory.createForClass(AuditLog);
AuditLogSchema.index({ createdAt: -1 });
AuditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });
AuditLogSchema.index({ actorId: 1, createdAt: -1 });
