import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateColumnDto {
  @IsString()
  @IsNotEmpty({ message: '欄位名稱不能為空' })
  @MaxLength(100, { message: '欄位名稱不能超過 100 個字元' })
  name!: string;
}
