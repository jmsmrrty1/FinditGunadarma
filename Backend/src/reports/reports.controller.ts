import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  Put,
  Query,
  UploadedFile,
  UseFilters,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { ReportsService } from './reports.service.js';
import {
  ArchiveExpiredDto,
  DeleteReportDto,
  DtoLaporan,
  ListReportsDto,
  UpdateDto,
  UpdateStatusReportsDto,
} from '../dto/reports.dto.js';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { Throttle } from '../common/throttler.js';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  IMAGE_UPLOAD_OPTIONS,
  ImageUploadExceptionFilter,
} from '../utills/image.utills.js';

@Controller('reports')
@UseFilters(ImageUploadExceptionFilter)
export class ReportsController {
  constructor(private readonly laporanService: ReportsService) {}

  @Post('/create')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('photo', IMAGE_UPLOAD_OPTIONS))
  async create(
    @Body() laporandto: DtoLaporan,
    @UploadedFile() photo?: Express.Multer.File,
  ) {
    return this.laporanService.create(laporandto, photo);
  }

  @Get('/stats')
  async stats() {
    return this.laporanService.getPublicStats();
  }

  @Get('/findAll')
  async findAll(@Query() query: ListReportsDto) {
    return this.laporanService.findAll(query, false);
  }

  @Get('/findOne/:id')
  async findOne(@Param('id') id: string) {
    return this.laporanService.findOne(id, false);
  }

  @Post('/manage-lookup/:id')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async manageLookup(@Param('id') id: string, @Body() body: DeleteReportDto) {
    return this.laporanService.verifyManageLookup(id, body.manage_code);
  }

  @Post('/withdraw/:id')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async withdraw(@Param('id') id: string, @Body() body: DeleteReportDto) {
    return this.laporanService.withdraw(id, body.manage_code);
  }

  @Put('/update/:id')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @UseInterceptors(FileInterceptor('photo', IMAGE_UPLOAD_OPTIONS))
  async update(
    @Param('id') id: string,
    @Body() updateDto: UpdateDto,
    @UploadedFile() photo?: Express.Multer.File,
  ) {
    return this.laporanService.update(id, updateDto, photo);
  }

  @Delete('/delete/:id')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  async delete(@Param('id') id: string, @Body() body: DeleteReportDto) {
    return this.laporanService.delete(id, body.manage_code);
  }
}

// Untuk Admin
@Controller('admin/reports')
@UseGuards(JwtAuthGuard)
export class AdminReportsController {
  constructor(private readonly serviceReports: ReportsService) {}

  @Get('/findAll')
  async findAllAdmin(@Query() query: ListReportsDto) {
    return this.serviceReports.findAll(query, true);
  }

  @Get('/archive-candidates')
  async archiveCandidates() {
    return this.serviceReports.getArchiveCandidates();
  }

  @Post('/archive-expired')
  @HttpCode(200)
  async archiveExpired(@Body() body?: ArchiveExpiredDto) {
    return this.serviceReports.archiveExpired(body?.ids);
  }

  @Get('/findOne/:id')
  async findOneAdmin(@Param('id') id: string) {
    return this.serviceReports.findOne(id, true);
  }

  @Put('/updateStatus/:id')
  async updateStatus(
    @Param('id') id: string,
    @Body() updateDto: UpdateStatusReportsDto,
  ) {
    return this.serviceReports.updateStatusReport(id, updateDto);
  }

  @Delete('/delete/:id')
  async deleteByAdmin(@Param('id') id: string) {
    return this.serviceReports.adminDelete(id);
  }
}
