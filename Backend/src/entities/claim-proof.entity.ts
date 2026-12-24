import { Column, CreateDateColumn, Entity, PrimaryColumn } from 'typeorm';

@Entity('claim_proofs')
export class ClaimProof {
  @PrimaryColumn({ type: 'varchar', length: 64 })
  filename: string;

  @Column({ type: 'varchar', length: 50 })
  mime: string;

  @Column({ type: 'bytea' })
  data: Buffer;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
