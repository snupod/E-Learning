import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

/** Pesan masuk dari form "Butuh bantuan?" / halaman Hubungi Kami. */
@Schema({ collection: 'contact_messages', timestamps: true })
export class ContactMessage {
  @Prop({ required: true, trim: true, maxlength: 160 })
  name!: string;

  @Prop({ required: true, trim: true, lowercase: true, maxlength: 254 })
  email!: string;

  @Prop({ default: '', trim: true, maxlength: 160 })
  organization?: string;

  @Prop({ required: true, trim: true, maxlength: 80 })
  topic!: string;

  @Prop({ required: true, trim: true, maxlength: 1500 })
  message!: string;

  /** true setelah tim menindaklanjuti (untuk penanganan admin ke depan). */
  @Prop({ default: false })
  handled?: boolean;
}

export type ContactMessageDocument = HydratedDocument<ContactMessage>;
export const ContactMessageSchema = SchemaFactory.createForClass(ContactMessage);
