import type { BoardRole } from '@/generated/prisma/client';
import { Permission } from './permission.enum';

// 角色權限管理
export const ROLE_PERMISSIONS: Record<BoardRole, ReadonlySet<Permission>> = {
  GUEST: new Set<Permission>([Permission.VIEW_BOARD, Permission.VIEW_MEMBERS]),
  MEMBER: new Set<Permission>([
    Permission.VIEW_BOARD,
    Permission.VIEW_MEMBERS,
    Permission.CREATE_COLUMN,
    Permission.CREATE_TASK,
    Permission.UPDATE_TASK,
    Permission.MOVE_TASK,
  ]),

  ADMIN: new Set<Permission>(Object.values(Permission)),
};
