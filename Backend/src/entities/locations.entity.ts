import { PrimaryGeneratedColumn, Column, Entity, Index, OneToMany, type Relation } from "typeorm";
import { Reports } from "./reports.entity.js";

@Entity()
@Index('uq_locations_campus_building_area', ['campus', 'building', 'area_name'], { unique: true })
export class Locations {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({ type: 'varchar', length: 100 })
    campus: string;

    @Column({ type: 'varchar', length: 100 })
    building: string;

    @Column({ type: 'varchar', length: 150 })
    area_name: string;
    
    @OneToMany(() => Reports, (reports) => reports.locations)
    reports: Relation<Reports[]>;
}