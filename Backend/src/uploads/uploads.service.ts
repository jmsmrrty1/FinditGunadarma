import {
  BadRequestException,
  Injectable,
  Optional,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import { basename } from 'node:path';
import { Repository } from 'typeorm';
import { ClaimProof } from '../entities/claim-proof.entity.js';
import { ReportPhoto } from '../entities/report-photo.entity.js';
import {
  MAX_IMAGE_BYTES,
  UPLOADED_IMAGE_PATH_REGEX,
  detectImageType,
} from '../utills/image.utills.js';

const PHOTO_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$/;

@Injectable()
export class UploadsService {
  private tableReady = false;
  private proofTableReady = false;

  constructor(
    @InjectRepository(ReportPhoto)
    private readonly repoPhoto: Repository<ReportPhoto>,
    @Optional()
    @InjectRepository(ClaimProof)
    private readonly repoProof?: Repository<ClaimProof>,
  ) {}

  private async ensureTable() {
    if (this.tableReady) return;
    await this.repoPhoto.query(`
      CREATE TABLE IF NOT EXISTS "report_photos" (
        "filename" varchar(64) NOT NULL,
        "mime" varchar(50) NOT NULL,
        "data" bytea NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_report_photos_filename" PRIMARY KEY ("filename")
      );
      ALTER TABLE "report_photos" ENABLE ROW LEVEL SECURITY;
    `);
    this.tableReady = true;
  }

  private async ensureProofTable() {
    if (this.proofTableReady || !this.repoProof) return;
    await this.repoProof.query(`
      CREATE TABLE IF NOT EXISTS "claim_proofs" (
        "filename" varchar(64) NOT NULL,
        "mime" varchar(50) NOT NULL,
        "data" bytea NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_claim_proofs_filename" PRIMARY KEY ("filename")
      );
      ALTER TABLE "claim_proofs" ENABLE ROW LEVEL SECURITY;
    `);
    this.proofTableReady = true;
  }

  private validateImageFile(file: { buffer: Buffer; size: number }) {
    if (!file?.buffer?.length || file.size === 0) {
      throw new BadRequestException('File foto kosong atau rusak.');
    }
    if (file.size > MAX_IMAGE_BYTES || file.buffer.length > MAX_IMAGE_BYTES) {
      throw new BadRequestException('Ukuran foto maksimal 3 MB.');
    }
    const type = detectImageType(file.buffer);
    if (!type) {
      throw new BadRequestException(
        'File bukan gambar JPG, PNG, atau WebP yang valid',
      );
    }
    return type;
  }

  async saveImage(file: { buffer: Buffer; size: number }) {
    const type = this.validateImageFile(file);

    await this.ensureTable();
    const filename = `${randomUUID()}.${type.ext}`;
    await this.repoPhoto.save(
      this.repoPhoto.create({
        filename,
        mime: type.mime,
        data: file.buffer,
      }),
    );

    const relativePath = `/uploads/reports/${filename}`;
    return {
      path: relativePath,
      mime: type.mime,
      size: file.size,
    };
  }

  async saveClaimProof(file: { buffer: Buffer; size: number }) {
    if (!this.repoProof) {
      throw new BadRequestException('Penyimpanan bukti klaim belum tersedia.');
    }
    const type = this.validateImageFile(file);
    await this.ensureProofTable();
    const filename = `${randomUUID()}.${type.ext}`;
    await this.repoProof.save(
      this.repoProof.create({
        filename,
        mime: type.mime,
        data: file.buffer,
      }),
    );
    return {
      filename,
      mime: type.mime,
      size: file.size,
    };
  }

  async getClaimProof(
    filename: string,
  ): Promise<{ mime: string; data: Buffer } | null> {
    if (!PHOTO_FILENAME_REGEX.test(filename) || !this.repoProof) {
      return null;
    }
    await this.ensureProofTable();
    const found = await this.repoProof.findOne({ where: { filename } });
    if (!found) return null;
    return { mime: found.mime, data: found.data };
  }

  async removeClaimProof(filename: string): Promise<boolean> {
    if (!PHOTO_FILENAME_REGEX.test(filename) || !this.repoProof) {
      return false;
    }
    await this.ensureProofTable();
    const result = await this.repoProof.delete({ filename });
    return (result.affected ?? 0) > 0;
  }

  async getImage(filename: string): Promise<{ mime: string; data: Buffer } | null> {
    if (!PHOTO_FILENAME_REGEX.test(filename)) {
      return null;
    }
    await this.ensureTable();
    const found = await this.repoPhoto.findOne({ where: { filename } });
    if (!found) return null;
    return { mime: found.mime, data: found.data };
  }

  /** Hapus foto dari database saat laporan dihapus atau diganti. */
  async remove(path: string): Promise<boolean> {
    const cleanPath = path.startsWith('http') ? new URL(path).pathname : path;
    if (!UPLOADED_IMAGE_PATH_REGEX.test(cleanPath)) return false;
    await this.ensureTable();
    const result = await this.repoPhoto.delete({
      filename: basename(cleanPath),
    });
    return (result.affected ?? 0) > 0;
  }
}
