import {
  Body,
  Controller,
  Get,
  HttpCode,
  NotFoundException,
  Optional,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Res,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { ClaimsService } from './claims.service.js';
import {
  ConfirmHandoverDto,
  DtoClaims,
  ListClaimsDto,
  UpdateClaimStatusDto,
} from '../dto/claims.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Throttle } from '../common/throttler.js';
import { UploadsService } from '../uploads/uploads.service.js';
import {
  IMAGE_UPLOAD_OPTIONS,
  ImageUploadExceptionFilter,
} from '../utills/image.utills.js';

@Controller('claims')
@UseFilters(ImageUploadExceptionFilter)
export class ClaimsController {
  constructor(private readonly servisKlaim: ClaimsService) {}

  // Untuk Pengguna
  @Post('/create')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('proof', IMAGE_UPLOAD_OPTIONS))
  async create(
    @Body() createKlaim: DtoClaims,
    @UploadedFile() proof?: Express.Multer.File,
  ) {
    return this.servisKlaim.create(createKlaim, proof);
  }
}

// Untuk Admin
@Controller('admin/claims')
@UseGuards(JwtAuthGuard)
export class AdminClaimsController {
  constructor(
    private readonly servisKlaim: ClaimsService,
    @Optional() private readonly uploadsService?: UploadsService,
  ) {}

  @Get('/find')
  async getAll(@Query() query: ListClaimsDto) {
    return this.servisKlaim.findAll(query);
  }

  @Get('/proof/:filename')
  async serveProof(@Param('filename') filename: string, @Res() res: Response) {
    if (!this.uploadsService) {
      throw new NotFoundException('Layanan foto bukti tidak tersedia');
    }
    const img = await this.uploadsService.getClaimProof(filename);
    if (!img) {
      throw new NotFoundException('Foto bukti klaim tidak ditemukan');
    }
    res.setHeader('Content-Type', img.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(img.data);
  }

  @Get('/find/:id')
  async getOne(@Param('id', ParseIntPipe) id: number) {
    return this.servisKlaim.findOne(id);
  }

  @Put('perbaruiStatus/:id')
  async updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Body() updateStatus: UpdateClaimStatusDto,
  ) {
    return this.servisKlaim.updateStatus(id, updateStatus);
  }

  @Post(':id/handover')
  @HttpCode(200)
  async confirmHandover(
    @Param('id', ParseIntPipe) id: number,
    @Body() body?: ConfirmHandoverDto,
  ) {
    return this.servisKlaim.confirmHandover(id, body?.handover_code);
  }
}
