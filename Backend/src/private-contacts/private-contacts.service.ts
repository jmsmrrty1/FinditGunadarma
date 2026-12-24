import {
  BadRequestException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { PrivateContact } from '../entities/privateContact.entity.js';
import { Repository } from 'typeorm';
import { DTOContact, updateContact } from '../dto/privateContact.dto.js';
import { Reports } from '../entities/reports.entity.js';
import { verifyPassword } from '../utills/password.utills.js';

@Injectable()
export class PrivateContactsService {
  constructor(
    @InjectRepository(PrivateContact)
    private readonly repoKontak: Repository<PrivateContact>,
    @InjectRepository(Reports)
    private readonly repoLaporan: Repository<Reports>,
  ) {}

  private async assertManageCode(reportId: string, manageCode: string): Promise<Reports> {
    const report = await this.repoLaporan.findOne({
      where: { id: reportId },
      select: { id: true, manage_code_hash: true },
    });

    if (!report) {
      throw new NotFoundException('Maaf, Tidak Ditemukan Laporan Pengguna');
    }

    const ok = await verifyPassword(manageCode, report.manage_code_hash);
    if (!ok) {
      throw new UnauthorizedException('Kode pengelolaan tidak cocok');
    }

    return report;
  }

  async create(dtoKontak: DTOContact) {
    const { reportId, manage_code, ...dataKontak } = dtoKontak;
    const report = await this.assertManageCode(reportId, manage_code);

    const existing = await this.repoKontak.findOne({
      where: { reports: { id: report.id } },
    });

    if (existing) {
      throw new BadRequestException('Kontak untuk laporan ini sudah terdaftar');
    }

    const kontakBaru = this.repoKontak.create({
      ...dataKontak,
      reports: report,
    });

    const saved = await this.repoKontak.save(kontakBaru);

    return {
      status: 201,
      message: 'Sukses',
      data: {
        id: saved.id,
        reportId: report.id,
        contact_name: saved.contact_name,
        contact_method: saved.contact_method,
      },
    };
  }

  async findByOne(idOrReportId: string | number) {
    const key = String(idOrReportId).trim();
    const isNumeric = /^\d+$/.test(key);

    const kontak = await this.repoKontak.findOne({
      where: isNumeric ? { id: Number(key) } : { reports: { id: key } },
      relations: { reports: true },
    });

    if (!kontak) {
      throw new NotFoundException('Maaf, Kontak Anda Tidak Ada');
    }

    return {
      status: 200,
      message: 'Sukses',
      data: {
        id: kontak.id,
        reportId: kontak.reports?.id ?? null,
        contact_name: kontak.contact_name,
        contact_method: kontak.contact_method,
        contact_value: kontak.contact_value,
      },
    };
  }

  async update(id: number, dtoUpdate: updateContact) {
    const existing = await this.repoKontak.findOne({
      where: { id },
      relations: { reports: true },
    });

    if (!existing || !existing.reports) {
      throw new NotFoundException('Maaf, Tidak Ditemukan Kontak Anda');
    }

    const { manage_code, ...perbaruiKontak } = dtoUpdate;
    await this.assertManageCode(existing.reports.id, manage_code);

    Object.assign(existing, perbaruiKontak);
    const saved = await this.repoKontak.save(existing);

    return {
      status: 200,
      message: 'Sukses',
      data: {
        id: saved.id,
        reportId: existing.reports.id,
        contact_name: saved.contact_name,
        contact_method: saved.contact_method,
      },
    };
  }

  async delete(id: number) {
    const existing = await this.repoKontak.findOne({
      where: { id },
      relations: { reports: true },
    });

    if (!existing) {
      throw new NotFoundException('Maaf, Tidak Ditemukan Kontak Anda');
    }

    await this.repoKontak.delete({ id: existing.id });

    return {
      status: 200,
      message: 'Success',
      data: { id: existing.id },
    };
  }
}
