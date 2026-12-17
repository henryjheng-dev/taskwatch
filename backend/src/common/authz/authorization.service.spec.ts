import { ForbiddenException, NotFoundException } from '@nestjs/common';
import {
  AuthorizationService,
  type BoardMemberIdentity,
} from './authorization.service';
import { Permission } from './permission.enum';
import { ROLE_PERMISSIONS } from './role-permissions';
import type { PrismaService } from '../../prisma/prisma.service';

jest.mock('../../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

describe('AuthorizationService', () => {
  const boardMemberFindUnique = jest.fn();
  const prisma = {
    boardMember: { findUnique: boardMemberFindUnique },
  } as unknown as PrismaService;
  const service = new AuthorizationService(prisma);

  const member = (
    role: 'GUEST' | 'MEMBER' | 'ADMIN',
    userId = 7,
  ): BoardMemberIdentity => ({ userId, role });

  beforeEach(() => {
    boardMemberFindUnique.mockReset();
  });

  describe('角色權限矩陣', () => {
    const expectPermissions = (
      role: keyof typeof ROLE_PERMISSIONS,
      expected: Permission[],
    ) => {
      const actual = [...ROLE_PERMISSIONS[role]].sort();
      expect(actual).toEqual([...expected].sort());
    };

    it('GUEST 的允許集合與預期完全相同', () => {
      expectPermissions('GUEST', [
        Permission.VIEW_BOARD,
        Permission.VIEW_MEMBERS,
      ]);
    });

    it('MEMBER 的允許集合與預期完全相同', () => {
      expectPermissions('MEMBER', [
        Permission.VIEW_BOARD,
        Permission.VIEW_MEMBERS,
        Permission.CREATE_COLUMN,
        Permission.CREATE_TASK,
        Permission.UPDATE_TASK,
        Permission.MOVE_TASK,
      ]);
    });

    it('ADMIN 的允許集合與預期完全相同', () => {
      expectPermissions('ADMIN', [
        Permission.VIEW_BOARD,
        Permission.UPDATE_BOARD,
        Permission.ARCHIVE_BOARD,
        Permission.RESTORE_BOARD,
        Permission.VIEW_MEMBERS,
        Permission.SEARCH_MEMBERS,
        Permission.ADD_MEMBER,
        Permission.UPDATE_MEMBER_ROLE,
        Permission.REMOVE_MEMBER,
        Permission.CREATE_COLUMN,
        Permission.UPDATE_COLUMN,
        Permission.DELETE_COLUMN,
        Permission.REORDER_COLUMNS,
        Permission.CREATE_TASK,
        Permission.UPDATE_TASK,
        Permission.DELETE_TASK,
        Permission.MOVE_TASK,
      ]);
    });
  });

  describe('requirePermission', () => {
    it('非成員會回 404，而不是 403', async () => {
      boardMemberFindUnique.mockResolvedValue(null);

      await expect(
        service.requirePermission(7, 10, Permission.VIEW_BOARD),
      ).rejects.toBeInstanceOf(NotFoundException);
      expect(boardMemberFindUnique).toHaveBeenCalledWith({
        where: { boardId_userId: { boardId: 10, userId: 7 } },
        select: { userId: true, role: true },
      });
    });

    it('GUEST 沒有權限時回 403', async () => {
      boardMemberFindUnique.mockResolvedValue(member('GUEST'));

      await expect(
        service.requirePermission(7, 10, Permission.MOVE_TASK),
      ).rejects.toThrow(new ForbiddenException('您沒有權限執行此操作'));
    });

    it('MEMBER 有權限時回傳成員身分', async () => {
      const identity = member('MEMBER');
      boardMemberFindUnique.mockResolvedValue(identity);

      await expect(
        service.requirePermission(7, 10, Permission.MOVE_TASK),
      ).resolves.toEqual(identity);
    });

    it('ADMIN 有權限時回傳成員身分', async () => {
      const identity = member('ADMIN');
      boardMemberFindUnique.mockResolvedValue(identity);

      await expect(
        service.requirePermission(7, 10, Permission.DELETE_TASK),
      ).resolves.toEqual(identity);
    });
  });

  describe('requireOwner', () => {
    it('owner 本人會通過', () => {
      expect(() => service.requireOwner({ ownerId: 7 }, 7)).not.toThrow();
    });

    it('非 owner 會回 403 並使用自訂訊息', () => {
      expect(() =>
        service.requireOwner({ ownerId: 7 }, 8, '只有看板擁有者才能封存'),
      ).toThrow(new ForbiddenException('只有看板擁有者才能封存'));
    });
  });

  // GUEST 不能刪任務由 TasksService.remove() 先擋，不是 requireCreatorOrAdmin 的責任。

  describe('requireCreatorOrAdmin', () => {
    it('MEMBER 且是建立者時允許', () => {
      expect(() =>
        service.requireCreatorOrAdmin(
          { createdBy: 7 },
          member('MEMBER'),
          Permission.DELETE_TASK,
        ),
      ).not.toThrow();
    });

    it('ADMIN 且非建立者時允許', () => {
      expect(() =>
        service.requireCreatorOrAdmin(
          { createdBy: 8 },
          member('ADMIN'),
          Permission.DELETE_TASK,
        ),
      ).not.toThrow();
    });

    it('MEMBER 且非建立者時回 403 並使用自訂訊息', () => {
      expect(() =>
        service.requireCreatorOrAdmin(
          { createdBy: 8 },
          member('MEMBER'),
          Permission.DELETE_TASK,
          '只有 ADMIN 或任務建立者才能刪除任務',
        ),
      ).toThrow(new ForbiddenException('只有 ADMIN 或任務建立者才能刪除任務'));
    });
  });

  describe('requireSelfOrAdmin', () => {
    it('目標是自己時允許，即使角色是 GUEST', () => {
      expect(() =>
        service.requireSelfOrAdmin(
          7,
          member('GUEST'),
          Permission.REMOVE_MEMBER,
        ),
      ).not.toThrow();
    });

    it('目標是別人且操作者為 ADMIN 時允許', () => {
      expect(() =>
        service.requireSelfOrAdmin(
          8,
          member('ADMIN'),
          Permission.REMOVE_MEMBER,
        ),
      ).not.toThrow();
    });

    it('目標是別人且操作者為 MEMBER 時回 403', () => {
      expect(() =>
        service.requireSelfOrAdmin(
          8,
          member('MEMBER'),
          Permission.REMOVE_MEMBER,
        ),
      ).toThrow(new ForbiddenException('您沒有權限執行此操作'));
    });
  });
});
