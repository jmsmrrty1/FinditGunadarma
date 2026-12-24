import {
  BadRequestException,
  Injectable,
  type OnModuleInit,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { UPLOADED_IMAGE_PATH_REGEX, detectImageType } from '../utills/image.utills.js';

@Injectable()
export class UploadsService implements OnModuleInit {
  /** Folder fisik: <UPLOAD_DIR>/reports */
  private readonly dir: string;
  private readonly baseUrl: string;

  constructor(config: ConfigService) {
    const configuredDir = config.get<string>('UPLOAD_DIR');
    const baseDir = configuredDir
      ? resolve(process.cwd(), configuredDir)
      : process.env.VERCEL
        ? join(tmpdir(), 'uploads')
        : resolve(process.cwd(), 'uploads');
    this.dir = join(baseDir, 'reports');
    const rawUrl = config.get<string>('BASE_URL') ?? config.get<string>('APP_URL');
    this.baseUrl = rawUrl?.replace(/\/$/, '') ?? 'http://localhost:3000';
  }

  async onModuleInit() {
    try {
      await mkdir(this.dir, { recursive: true });
    } catch (err) {
      console.warn('UploadsService mkdir skipped:', err);
    }
  }

  async saveImage(file: { buffer: Buffer; size: number }) {
    const type = detectImageType(file.buffer);
    if (!type) {
      throw new BadRequestException(
        'File bukan gambar JPG, PNG, atau WebP yang valid',
      );
    }

    // Nama file dibuat server (UUID). Nama asli dari klien tidak dipakai sama sekali,
    // sehingga path traversal (../) dan ekstensi berbahaya tidak mungkin terjadi.
    const filename = `${randomUUID()}.${type.ext}`;
    await writeFile(join(this.dir, filename), file.buffer, { flag: 'wx' });

    const relativePath = `/uploads/reports/${filename}`
    return {
      path: `${this.baseUrl}${relativePath}`, // simpan nilai ini di kolom photo_url
      mime: type.mime,
      size: file.size,
    };
  }

  /** Hapus file, misalnya saat admin menghapus laporan. Aman dari path traversal. */
  async remove(path: string): Promise<boolean> {
    const cleanPath = path.startsWith('http') ? new URL(path).pathname : path;
    if (!UPLOADED_IMAGE_PATH_REGEX.test(cleanPath)) return false;
    try {
      await unlink(join(this.dir, basename(cleanPath)));
      return true;
    } catch (err: any) {
      if (err?.code === 'ENOENT') return false;
      throw err;
    }
  }
}