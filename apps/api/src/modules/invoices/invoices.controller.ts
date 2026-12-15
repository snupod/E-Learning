import { Controller, Get, StreamableFile } from '@nestjs/common';
import { z } from 'zod';
import { CurrentUser } from '../../common/decorators/current-user.decorator.js';
import type { AuthenticatedUser } from '../../common/decorators/current-user.decorator.js';
import { ZParam } from '../../common/decorators/z-params.decorator.js';
import { InvoicesService } from './invoices.service.js';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Get(':orderId/pdf')
  async download(
    @ZParam('orderId', z.string().min(1).max(120)) orderId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    const { filename, stream } = await this.invoices.download(orderId, user);
    return new StreamableFile(stream, {
      type: 'application/pdf',
      disposition: `attachment; filename="${filename}"`,
      // Dokumen privat: proxy/browser tidak boleh menyimpannya bersama.
    });
  }
}
