import { IsString, IsInt } from "class-validator";
import { OmitType, PickType} from "@nestjs/mapped-types";

export class LocationsDto {
    @IsInt()
    id: number;

    @IsString()
    campus: string;

    @IsString()
    building: string;

    @IsString()
    area_name: string;
}

export class TambahLokasi extends PickType (LocationsDto, ["campus", "building", "area_name"]) {}

export class UpdateLokasi extends OmitType (LocationsDto, ['id']) {}