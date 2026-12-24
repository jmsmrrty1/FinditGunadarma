import { randomBytes } from 'node:crypto';
import { verifyPassword, hashPassword } from '../utills/password.utills.js';
import { InjectRepository } from '@nestjs/typeorm';
import { FindOptionsOrder, FindOptionsWhere, In, LessThanOrEqual, Like, Repository } from 'typeorm';
import {
  DtoLaporan,
  ListReportsDto,
  UpdateDto,
  UpdateStatusReportsDto,
} from '../dto/reports.dto.js';
import { Categories } from '../entities/categories.entity.js';
import { Locations } from '../entities/locations.entity.js';
import { LostAndFoundStatus, Reports } from '../entities/reports.entity.js';
import {
  dateRange,
  escapeLike,
  getSkip,
  toPaginated,
} from '../utills/pagination.utills.js';
import { Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { UploadsService } from '../uploads/uploads.service.js';

export const ARCHIVE_DAYS = 30;

@Injectable()
export class ReportsService {
  constructor(
    @InjectRepository(Categories)
    private readonly repoKategori: Repository<Categories>,
    @InjectRepository(Locations)
    private readonly repoLokasi: Repository<Locations>,
    @InjectRepository(Reports)
    private readonly repoLaporan: Repository<Reports>,
    private readonly uploadService: UploadsService,
  ) {}

  private async generateCustomId(): Promise<string> {
    const prefix = 'FIND-26';

    const lastReport = await this.repoLaporan
      .createQueryBuilder('reports')
      .where('reports.id LIKE :prefix', { prefix: `${prefix}%` })
      .orderBy('LENGTH(reports.id)', 'DESC')
      .addOrderBy('reports.id', 'DESC')
      .getOne();

    if (!lastReport) {
      return `${prefix}001`;
    }

    const lastNumberString = lastReport.id.replace(prefix, '');
    const nextNumber = parseInt(lastNumberString, 10) + 1;
    const formattedNumber = String(nextNumber).padStart(3, '0');

    return `${prefix}${formattedNumber}`;
  }

  async create(dtoLaporan: DtoLaporan, photo?: Express.Multer.File) {
    const customId = await this.generateCustomId();
    const { categoryId, locationId, ...reportData } = dtoLaporan;

    const kategori = await this.repoKategori.findOne({
      where: {
        id: categoryId,
      },
    });

    const lokasi = await this.repoLokasi.findOne({
      where: {
        id: locationId,
      },
    });

    if (!kategori) {
      throw new NotFoundException(
        'Sepertinya Tidak Menemukan Kategori Yang Sesuai',
      );
    }

    if (!lokasi) {
      throw new NotFoundException(
        'Sepertinya Tidak Menemukan Lokasi Yang Dicar',
      );
    }

    let photoPath: string | null = null;
    if (photo) {
      photoPath = (await this.uploadService.saveImage(photo)).path;
    }

    // Generate manage_code dan simpan sebagai hash
    const manageCode = randomBytes(16).toString('hex');
    const manageCodeHash = await hashPassword(manageCode);

    try {
      const laporanBaru = this.repoLaporan.create({
        id: customId,
        ...reportData,
        categories: kategori,
        locations: lokasi,
        photo_url_optional: photoPath,
        manage_code_hash: manageCodeHash,
      });

      const saved = await this.repoLaporan.save(laporanBaru);

      // Kembalikan manage_code asli HANYA di sini, satu kali, tanpa manage_code_hash
      return {
        status: 201,
        message: 'Sukses',
        data: {
          id: saved.id,
          report_type: saved.report_type,
          item_name: saved.item_name,
          description_public: saved.description_public,
          event_date: saved.event_date,
          event_time_optional: saved.event_time_optional,
          photo_url_optional: saved.photo_url_optional,
          status: saved.status,
          createdAt: saved.createdAt,
          updatedAt: saved.updatedAt,
          categories: saved.categories,
          locations: saved.locations,
          manage_code: manageCode,
        },
      };
    } catch (err) {
      if (photoPath) await this.uploadService.remove(photoPath);
      throw err;
    }
  }

  async findAll(query: ListReportsDto, includePending = false) {
    const {
      page,
      limit,
      order,
      sort_by,
      search,
      report_type,
      category_id,
      location_id,
      status,
      date_from,
      date_to,
    } = query;

    const base: FindOptionsWhere<Reports> = {};
    if (report_type) base.report_type = report_type;
    if (includePending) {
      if (status) base.status = status as any;
    } else {
      // Publik hanya boleh melihat laporan yang sudah disetujui (lost/found), bukan pending
      if (status && status !== 'pending') {
        base.status = status as any;
      } else {
        base.status = In(['lost', 'found']) as any;
      }
    }
    if (category_id) base.categories = { id: category_id };
    if (location_id) base.locations = { id: location_id };

    const range = dateRange(date_from, date_to);
    if (range) base.event_date = range as any;

    const where: FindOptionsWhere<Reports> | FindOptionsWhere<Reports>[] =
      search
        ? [
            { ...base, item_name: Like(`%${escapeLike(search)}%`) },
            { ...base, description_public: Like(`%${escapeLike(search)}%`) },
          ]
        : base;

    const orderBy = {
      [sort_by]: order,
      id: 'DESC',
    } as FindOptionsOrder<Reports>;

    const [data, total] = await this.repoLaporan.findAndCount({
      where,
      relations: { categories: true, locations: true },
      order: orderBy,
      skip: getSkip(page, limit),
      take: limit,
    });

    return toPaginated(data, total, page, limit);
  }

  async findOne(id: string, includePending = false) {
    const cariID = await this.repoLaporan.findOne({
      where: includePending
        ? { id }
        : {
            id,
            status: In([
              LostAndFoundStatus.LOST,
              LostAndFoundStatus.FOUND,
              LostAndFoundStatus.HANDED_OVER,
              LostAndFoundStatus.ARCHIVED,
            ]),
          },
      relations: {
        categories: true,
        locations: true,
      },
    });

    if (!cariID) {
      throw new NotFoundException(
        'Sepertinya Belum Dibuat Laporan Oleh Salah Satu Pelapor',
      );
    }

    return {
      status: 200,
      message: 'Sukses',
      data: cariID,
    };
  }

  async verifyManageLookup(id: string, manage_code: string) {
    const reportDenganHash = await this.repoLaporan.findOne({
      where: { id },
      select: { id: true, manage_code_hash: true },
    });

    if (!reportDenganHash) {
      throw new NotFoundException('Sepertinya Laporan Tidak Ditemukan');
    }

    const isValid = await verifyPassword(
      manage_code,
      reportDenganHash.manage_code_hash,
    );
    if (!isValid) {
      throw new UnauthorizedException('Kode pengelolaan tidak cocok');
    }

    const laporan = await this.repoLaporan.findOne({
      where: { id },
      relations: { categories: true, locations: true },
    });

    return {
      status: 200,
      message: 'Sukses',
      data: laporan,
    };
  }

  async update(
    id: string,
    updateLaporan: UpdateDto,
    photo?: Express.Multer.File,
  ) {
    const { manage_code, ...restDto } = updateLaporan;

    // Ambil hash untuk verifikasi manage_code
    const reportDenganHash = await this.repoLaporan.findOne({
      where: { id },
      select: { manage_code_hash: true },
    });

    if (!reportDenganHash) {
      throw new NotFoundException('Sepertinya Laporan Tidak Ditemukan');
    }

    if (!manage_code) {
      throw new UnauthorizedException('Kode manajemen wajib diisi');
    }

    const isValid = await verifyPassword(manage_code, reportDenganHash.manage_code_hash);
    if (!isValid) {
      throw new UnauthorizedException('Kode manajemen tidak cocok');
    }

    // Muat entitas penuh untuk operasi update
    const laporan = await this.repoLaporan.findOne({ where: { id } });
    if (!laporan) {
      throw new NotFoundException('Sepertinya Laporan Tidak Ditemukan');
    }

    const {
      locationId,
      categoryId,
      remove_photo_url_optional,
      ...updateDataLaporan
    } = restDto as any;

    if (locationId !== undefined) {
      const cariLokasi = await this.repoLokasi.findOne({
        where: { id: locationId },
      });
      if (!cariLokasi) {
        throw new NotFoundException('Tidak Ada Lokasi Ditemukan');
      }
      laporan.locations = cariLokasi;
    }

    if (categoryId !== undefined) {
      const cariKategori = await this.repoKategori.findOne({
        where: { id: categoryId },
      });
      if (!cariKategori) {
        throw new NotFoundException('Tidak Ditemukan Kategori');
      }
      laporan.categories = cariKategori;
    }

    const fotoLama = laporan.photo_url_optional;
    let fotoBaru: string | null | undefined;

    if (photo) {
      fotoBaru = (await this.uploadService.saveImage(photo)).path;
    } else if (remove_photo_url_optional) {
      fotoBaru = null;
    }

    Object.assign(laporan, updateDataLaporan);
    if (fotoBaru !== undefined) laporan.photo_url_optional = fotoBaru;

    let UpdateData;
    try {
      UpdateData = await this.repoLaporan.save(laporan);
    } catch (err) {
      if (photo && fotoBaru) await this.uploadService.remove(fotoBaru);
      throw err;
    }

    if (fotoBaru !== undefined && fotoLama) {
      await this.uploadService.remove(fotoLama);
    }

    return {
      status: 200,
      message: 'Sukses',
      data: UpdateData,
    };
  }

  async getPublicStats() {
    const [hilang, temu, selesai, diarsipkan] = await Promise.all([
      this.repoLaporan.count({
        where: { report_type: 'lost', status: LostAndFoundStatus.LOST },
      }),
      this.repoLaporan.count({
        where: { report_type: 'found', status: LostAndFoundStatus.FOUND },
      }),
      this.repoLaporan.count({
        where: { status: LostAndFoundStatus.HANDED_OVER },
      }),
      this.repoLaporan.count({
        where: { status: LostAndFoundStatus.ARCHIVED },
      }),
    ]);

    return {
      status: 200,
      message: 'Sukses',
      data: {
        hilang,
        temu,
        selesai,
        diarsipkan,
        archiveDays: ARCHIVE_DAYS,
      },
    };
  }

  async withdraw(id: string, manage_code: string) {
    const reportDenganHash = await this.repoLaporan.findOne({
      where: { id },
      select: { id: true, manage_code_hash: true },
    });

    if (!reportDenganHash) {
      throw new NotFoundException('Sepertinya Laporan Tidak Ditemukan');
    }
    if (!manage_code) {
      throw new UnauthorizedException('Kode manajemen wajib diisi');
    }
    const isValid = await verifyPassword(
      manage_code,
      reportDenganHash.manage_code_hash,
    );
    if (!isValid) {
      throw new UnauthorizedException('Kode manajemen tidak cocok');
    }

    const laporan = await this.repoLaporan.findOne({
      where: { id },
      relations: { categories: true, locations: true },
    });
    if (!laporan) {
      throw new NotFoundException('Sepertinya Laporan Tidak Ditemukan');
    }

    laporan.status = LostAndFoundStatus.ARCHIVED;
    laporan.archivedAt = new Date();
    laporan.archiveReason = 'withdrawn';
    await this.repoLaporan.save(laporan);

    return {
      status: 200,
      message: 'Laporan dipindahkan ke arsip',
      data: laporan,
    };
  }

  async getArchiveCandidates(days = ARCHIVE_DAYS) {
    const cutoff = new Date(Date.now() - days * 86_400_000);
    const rows = await this.repoLaporan.find({
      where: {
        status: In([LostAndFoundStatus.LOST, LostAndFoundStatus.FOUND]),
        createdAt: LessThanOrEqual(cutoff),
      },
      relations: { categories: true, locations: true },
      order: { createdAt: 'ASC' },
      take: 50,
    });
    return {
      status: 200,
      message: 'Sukses',
      data: rows,
      archiveDays: days,
    };
  }

  async archiveExpired(ids?: string[], days = ARCHIVE_DAYS) {
    const now = new Date();
    const cutoff = new Date(now.getTime() - days * 86_400_000);
    const where: FindOptionsWhere<Reports> = ids?.length
      ? {
          id: In(ids),
          status: In([LostAndFoundStatus.LOST, LostAndFoundStatus.FOUND]),
        }
      : {
          status: In([LostAndFoundStatus.LOST, LostAndFoundStatus.FOUND]),
          createdAt: LessThanOrEqual(cutoff),
        };

    const result = await this.repoLaporan.update(where, {
      status: LostAndFoundStatus.ARCHIVED,
      archivedAt: now,
      archiveReason: ids?.length ? 'manual_admin' : 'expired_30d',
    });

    return {
      status: 200,
      message: 'Sukses',
      data: {
        archivedCount: result.affected ?? 0,
        archiveDays: days,
      },
    };
  }

  async updateStatusReport(
    id: string,
    updateStatusDto: UpdateStatusReportsDto,
  ) {
    const laporan = await this.repoLaporan.findOne({ where: { id } });

    if (!laporan) {
      throw new NotFoundException('Sepertinya Laporan Tidak Ditemukan');
    }

    laporan.status = updateStatusDto.status;
    if (updateStatusDto.status === LostAndFoundStatus.HANDED_OVER) {
      laporan.handedOverAt = new Date();
    } else if (updateStatusDto.status === LostAndFoundStatus.ARCHIVED) {
      laporan.archivedAt = new Date();
      laporan.archiveReason = 'manual_admin';
    } else {
      laporan.archivedAt = null;
      laporan.archiveReason = null;
    }

    await this.repoLaporan.save(laporan);

    return {
      status: 200,
      message: 'Sukses',
      data: laporan,
    };
  }

  async delete(id: string, manage_code: string) {
    // Ambil hash untuk verifikasi manage_code
    const reportDenganHash = await this.repoLaporan.findOne({
      where: { id },
      select: { manage_code_hash: true },
    });

    if (!reportDenganHash) {
      throw new NotFoundException('Sepertinya Laporan Belum Di Buat');
    }

    if (!manage_code) {
      throw new UnauthorizedException('Kode manajemen wajib diisi');
    }

    const isValid = await verifyPassword(manage_code, reportDenganHash.manage_code_hash);
    if (!isValid) {
      throw new UnauthorizedException('Kode manajemen tidak cocok');
    }

    const tampilkanID = await this.repoLaporan.findOne({
      where: { id },
      relations: { categories: true, locations: true },
    });

    if (!tampilkanID) {
      throw new NotFoundException('Sepertinya Laporan Belum Di Buat');
    }

    await this.repoLaporan.delete({ id });
    if (tampilkanID.photo_url_optional) {
      await this.uploadService.remove(tampilkanID.photo_url_optional);
    }

    return {
      status: 200,
      message: 'success',
      data: tampilkanID,
    };
  }

  async adminDelete(id: string) {
    const laporan = await this.repoLaporan.findOne({
      where: { id },
      relations: { categories: true, locations: true },
    });

    if (!laporan) {
      throw new NotFoundException('Sepertinya Laporan Tidak Ditemukan');
    }

    await this.repoLaporan.delete({ id });
    if (laporan.photo_url_optional) {
      await this.uploadService.remove(laporan.photo_url_optional);
    }

    return {
      status: 200,
      message: 'success',
      data: { id: laporan.id },
    };
  }
}
