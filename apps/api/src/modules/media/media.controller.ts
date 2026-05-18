import { Body, Controller, Post } from '@nestjs/common';
import { z } from 'zod';
import { MediaService } from './media.service';
import { StaffOnly } from '../../common/auth/staff-only.guard';

const PresignBody = z.object({
  filename: z.string().min(1).max(200),
  contentType: z
    .string()
    .regex(/^image\/(jpeg|png|webp|avif|gif)$/, 'Only image types supported'),
  kind: z.enum(['products', 'categories', 'storefront']).optional(),
});

@Controller('media')
@StaffOnly()
export class MediaController {
  constructor(private readonly media: MediaService) {}

  @Post('presign')
  presign(@Body() body: unknown) {
    const parsed = PresignBody.parse(body);
    return this.media.presign(parsed);
  }
}
