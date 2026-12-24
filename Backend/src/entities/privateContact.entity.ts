import { Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn } from "typeorm";
import type { Reports } from "./reports.entity.js";

@Entity()
export class PrivateContact {
    @PrimaryGeneratedColumn()
    id: number;

    @ManyToOne("Reports", (reports: Reports) => reports.privatecontact, {onDelete: "CASCADE"})
    @JoinColumn({name: "report_id"})
    reports: Reports;

    @Column({ type: 'varchar', length: 100 })
    contact_name: string;

    @Column({ type: 'varchar', length: 50 })
    contact_method: string;

    @Column({ type: 'varchar', length: 150 })
    contact_value: string;
}