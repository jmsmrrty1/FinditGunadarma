import { Column, PrimaryColumn, Entity, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, OneToMany, Index, type Relation } from "typeorm";
import { Categories } from "./categories.entity.js";
import { Locations } from "./locations.entity.js";
import { PrivateContact } from "./privateContact.entity.js";
import { Claims } from "./claims.entity.js";

export enum LostAndFoundStatus {
  PENDING = 'pending',
  LOST = 'lost',
  FOUND = 'found',
  HANDED_OVER = 'handed_over',
  ARCHIVED = 'archived',
}
@Entity()
export class Reports {
    @PrimaryColumn({type: "varchar", length: 20})
    id: string;

    @Index()
    @Column({ type: 'varchar', length: 20 })
    report_type: string;

    @Index()
    @Column({ type: 'varchar', length: 150 })
    item_name: string;

    @Column({type: 'text'})
    description_public: string;

    @Index()
    @Column({type: 'date'})
    event_date: Date;

    @Column({ type: 'varchar', length: 50, nullable: true })
    event_time_optional: string;

    @Column({type: 'varchar', length: 255, nullable: true})
    photo_url_optional: string | null;

    @Index()
    @Column({type:"enum", enum:LostAndFoundStatus, default: LostAndFoundStatus.PENDING})
    status: LostAndFoundStatus;

    @Column({ type: 'varchar', length: 255, nullable: true, select: false })
    manage_code_hash: string | null;

    @Index()
    @CreateDateColumn({name: "created_at"})
    createdAt: Date;

    @UpdateDateColumn({name: "updated_at"})
    updatedAt: Date;

    @Column({ name: 'handed_over_at', type: 'timestamptz', nullable: true, default: null })
    handedOverAt: Date | null;

    @Column({ name: 'archived_at', type: 'timestamptz', nullable: true, default: null })
    archivedAt: Date | null;

    @Column({ name: 'archive_reason', type: 'varchar', length: 100, nullable: true, default: null })
    archiveReason: string | null;

    @Index()
    @ManyToOne(() => Categories, (categories) => categories.reports, {onDelete: "RESTRICT"})
    @JoinColumn({name: 'category_id'})
    categories: Relation<Categories>;

    @Index()
    @ManyToOne(() => Locations, (locations) => locations.reports, {onDelete: "RESTRICT"})
    @JoinColumn({name: 'location_id'})
    locations: Relation<Locations>;

    @OneToMany(() => PrivateContact, (privateContact) => privateContact.reports)
    privatecontact: Relation<PrivateContact>[];

    @OneToMany(() => Claims, (claims) => claims.report)
    claims: Relation<Claims[]>
}