import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateColumnDto {
  @IsString()
  @IsNotEmpty({ message: '欄位名稱不能為空' })
  @MaxLength(100, { message: '欄位名稱不能超過 100 個字元' })
  name!: string;

  @IsOptional()
  @IsInt({ message: 'position 必須是整數' })
  @Min(0, { message: 'position 不能為負數' })
  position?: number;
}
