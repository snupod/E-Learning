import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import type { UserRole } from '../../shared/index.js';
import type { ReadDocument } from '../../common/utils/read-document.js';

@Schema({ collection: 'users', timestamps: true })
export class User {
  @Prop({
    type: String,
    required: true,
    trim: true,
    minlength: 2,
    maxlength: 80,
  })
  name!: string;

  @Prop({ type: String, required: true, trim: true, lowercase: true })
  email!: string;

  @Prop({ type: String, required: true, select: false })
  passwordHash!: string;

  @Prop({ type: Date })
  emailVerifiedAt?: Date;

  @Prop({ type: String, select: false })
  googleSubject?: string;

  /** true bila password pernah di-set user sendiri (bukan akun Google murni). */
  @Prop({ type: Boolean, default: false })
  passwordSet?: boolean;

  @Prop({
    type: String,
    enum: ['student', 'mentor', 'admin'],
    required: true,
    default: 'student',
  })
  role!: UserRole;

  @Prop({ type: String, trim: true, maxlength: 400, default: '' })
  bio?: string;

  @Prop({ type: String, trim: true, maxlength: 500, default: '' })
  avatarUrl?: string;

  @Prop({ type: Boolean, required: true, default: true })
  isActive!: boolean;
}

export type UserDocument = HydratedDocument<
  User,
  { createdAt: Date; updatedAt: Date }
>;
export const UsersSchema = SchemaFactory.createForClass(User);

UsersSchema.index({ email: 1 }, { unique: true });
UsersSchema.index({ googleSubject: 1 }, { unique: true, sparse: true });
UsersSchema.index({ role: 1, isActive: 1 });
UsersSchema.index({ name: 'text', email: 'text' });

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  bio?: string;
  avatarUrl?: string;
  isActive: boolean;
  hasUserPassword: boolean;
  createdAt: Date;
}

export function toSafeUser(doc: ReadDocument<UserDocument>): SafeUser {
  return {
    id: String(doc._id),
    name: doc.name,
    email: doc.email,
    role: doc.role,
    bio: doc.bio,
    avatarUrl: doc.avatarUrl,
    isActive: doc.isActive,
    hasUserPassword: doc.passwordSet === true,
    createdAt: doc.createdAt,
  };
}
