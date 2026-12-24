import {
  BadRequestException,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Res,
  UploadedFile,
  UseFilters,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { Throttle } from '../common/throttler.js';
import {
  ImageUploadExceptionFilter,
  MAX_IMAGE_BYTES,
} from '../utills/image.utills.js';
import { UploadsService } from './uploads.service.js';

const ALLOWED_MIME = ['image/jpeg', 'image/png', 'image/webp'];

@Controller('uploads')
@UseFilters(ImageUploadExceptionFilter)
export class UploadsController {
  constructor(private readonly service: UploadsService) {}

  @Post('images')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_IMAGE_BYTES, files: 1 },
      fileFilter: (_req, file, cb) => {
        if (!ALLOWED_MIME.includes(file.mimetype)) {
          return cb(new BadRequestException('Hanya JPG, PNG, atau WebP'), false);
        }
        cb(null, true);
      },
    }),
  )
  upload(@UploadedFile() file: Express.Multer.File) {
    if (!file) {
      throw new BadRequestException('File tidak ditemukan (gunakan key "file")');
    }
    return this.service.saveImage(file);
  }

  @Get('reports/:filename')
  async serveImage(@Param('filename') filename: string, @Res() res: Response) {
    const img = await this.service.getImage(filename);
    if (!img) {
      throw new NotFoundException('Foto tidak ditemukan');
    }
    res.setHeader('Content-Type', img.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(img.data);
  }
}
