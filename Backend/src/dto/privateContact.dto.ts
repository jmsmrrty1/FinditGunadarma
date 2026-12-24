import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

export class DTOContact {
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  reportId: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  manage_code: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  contact_name: string;

  @IsString()
  @IsIn(['Email', 'WhatsApp', 'Telepon'])
  contact_method: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  contact_value: string;
}

export class updateContact {
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  manage_code: string;

  @IsString()
  @IsOptional()
  @MaxLength(100)
  contact_name?: string;

  @IsString()
  @IsOptional()
  @IsIn(['Email', 'WhatsApp', 'Telepon'])
  contact_method?: string;

  @IsString()
  @IsOptional()
  @MaxLength(150)
  contact_value?: string;
}
