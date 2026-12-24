import { Column, CreateDateColumn, Entity, Index, JoinColumn, ManyToOne, PrimaryGeneratedColumn, type Relation,} from "typeorm";
import { Reports } from "./reports.entity.js";

export enum ClaimStatus {
  PENDING = 'pending',
  APPROVED = 'approved',
  REJECTED = 'rejected',
}

@Entity()
export class Claims {
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne(() => Reports, (reports) => reports.claims, { onDelete: 'CASCADE' })
    @JoinColumn({name: "report_id"})
    report: Relation<Reports>;

    @Column({ type: 'varchar', length: 120 })
    claimant_name: string;

    @Column({ type: 'varchar', length: 30, nullable: true })
    student_number_optional: string;

    @Column({ type: 'varchar', length: 150 })
    contact_private: string;

    @Column({ type: 'text' })
    claim_details_private: string;

    @Index()
    @Column({type:"enum", enum:ClaimStatus, default:ClaimStatus.PENDING})
    status: ClaimStatus;

    @Index()
    @CreateDateColumn({name: "created_at"})
    createdAt: Date;

    @Column({ name: "reviewed_at", type: "timestamptz", nullable: true, default: null })
    reviewedAt: Date | null;
}