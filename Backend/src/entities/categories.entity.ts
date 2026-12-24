import { Entity, PrimaryGeneratedColumn, Column, OneToMany, type Relation } from "typeorm";
import { Reports } from "../entities/reports.entity.js";

@Entity()
export class Categories {
    @PrimaryGeneratedColumn()
    id: number

    @Column({ type: 'varchar', length: 100, unique: true })
    name: string;

    @OneToMany(() => Reports, (reports) => reports.categories)
    reports: Relation<Reports[]>;
}