import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsNotEmpty } from 'class-validator';
import { BoardRole } from '@/generated/prisma/client';

export class UpdateMemberRoleDto {
  @ApiProperty({ enum: BoardRole })
  @IsNotEmpty({ message: '角色不能為空' })
  @IsEnum(BoardRole, { message: '角色必須是 ADMIN、MEMBER 或 GUEST' })
  role!: BoardRole;
}
