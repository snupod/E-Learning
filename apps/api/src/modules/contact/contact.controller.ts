import { Controller, Post } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { UseGuards } from '@nestjs/common';
import { ZBody } from '../../common/decorators/z-params.decorator.js';
import { Public } from '../../common/decorators/public.decorator.js';
import { ContactService } from './contact.service.js';
import {
  createContactMessageSchema,
  type CreateContactMessageInput,
} from './contact.schemas.js';

@Controller('contact')
@UseGuards(ThrottlerGuard)
export class ContactController {
  constructor(private readonly contactService: ContactService) {}

  /** Form publik "Butuh bantuan?" — pesan disimpan lalu diteruskan ke inbox tim. */
  @Public()
  @Post()
  // Limit bisa dinaikkan untuk lingkungan uji via env (default produksi 3/menit).
@Throttle({ default: { limit: Number(process.env.THROTTLE_CONTACT_LIMIT ?? 3), ttl: 60_000 } })
  async create(
    @ZBody(createContactMessageSchema) body: CreateContactMessageInput,
  ) {
    await this.contactService.create(body);
    return { success: true };
  }
}
