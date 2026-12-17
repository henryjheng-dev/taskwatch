import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { Priority } from '@/generated/prisma/client';

export class CreateTaskDto {
  @IsString()
  @IsNotEmpty({ message: '任務標題不能為空' })
  @MaxLength(255, { message: '任務標題不能超過 255 個字元' })
  title!: string;

  @IsOptional()
  @IsString()
  description?: string;

  @ApiPropertyOptional({ enum: Priority })
  @IsOptional()
  @IsEnum(Priority, { message: '優先級必須是 LOW、MEDIUM 或 HIGH' })
  priority?: Priority;

  @IsOptional()
  @IsDateString({}, { message: '截止日期格式不正確，請使用 YYYY-MM-DD' })
  dueDate?: string;
}
