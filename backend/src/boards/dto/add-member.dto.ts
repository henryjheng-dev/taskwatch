import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty, IsOptional, IsString } from 'class-validator';
import { BoardRole } from '@/generated/prisma/client';

export class AddMemberDto {
  @IsString()
  @IsNotEmpty({ message: '請輸入名稱或 Email' })
  query!: string;

  @ApiPropertyOptional({ enum: BoardRole })
  @IsOptional()
  @IsEnum(BoardRole, { message: '角色必須是 ADMIN、MEMBER 或 GUEST' })
  role?: BoardRole;
}
