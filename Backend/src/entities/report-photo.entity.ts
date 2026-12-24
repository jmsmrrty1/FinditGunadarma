import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('report_photos')
export class ReportPhoto {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  filename: string;

  @Column({ type: 'varchar', length: 50 })
  mime: string;

  @Column({ type: 'bytea' })
  data: Buffer;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
