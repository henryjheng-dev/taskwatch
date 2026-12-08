import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BoardRole } from '@/generated/prisma/client';
import { AuthorizationService } from '../common/authz/authorization.service';
import { Permission } from '../common/authz/permission.enum';
import { CreateBoardDto } from './dto/create-board.dto';
import { UpdateBoardDto } from './dto/update-board.dto';

const BOARD_DETAIL_INCLUDE = {
  columns: {
    orderBy: { position: 'asc' },
    include: {
      tasks: {
        orderBy: { position: 'asc' },
      },
    },
  },
  boardMembers: {
    include: { user: { select: { id: true, name: true, email: true } } },
    orderBy: { joinedAt: 'asc' },
  },
} as const;

@Injectable()
export class BoardsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly authz: AuthorizationService,
  ) {}

  // Board
  async create(userId: number, dto: CreateBoardDto) {
    return this.prisma.board.create({
      data: {
        name: dto.name,
        ownerId: userId,
        boardMembers: {
          create: { userId, role: BoardRole.ADMIN },
        },
      },
      include: { boardMembers: { select: { userId: true, role: true } } },
    });
  }

  async findAll(userId: number) {
    return this.prisma.board.findMany({
      where: {
        boardMembers: { some: { userId } },
        archivedAt: null,
      },
      orderBy: { updatedAt: 'desc' },
      select: {
        id: true,
        name: true,
        ownerId: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { columns: true, boardMembers: true } },
      },
    });
  }

  async findArchived(userId: number) {
    const boards = await this.prisma.board.findMany({
      where: {
        boardMembers: { some: { userId } },
        archivedAt: { not: null },
      },
      orderBy: { archivedAt: 'desc' },
      select: {
        id: true,
        name: true,
        ownerId: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
        _count: { select: { columns: true, boardMembers: true } },
        boardMembers: {
          where: { userId },
          select: { role: true },
        },
      },
    });

    return boards.map(({ boardMembers, ...board }) => ({
      ...board,
      currentUserRole: boardMembers[0]?.role ?? null,
    }));
  }

  async findOne(boardId: number, userId: number) {
    await this.authz.requireMember(boardId, userId);

    return this.prisma.board.findUnique({
      where: { id: boardId },
      include: { ...BOARD_DETAIL_INCLUDE },
    });
  }

  async update(boardId: number, userId: number, dto: UpdateBoardDto) {
    await this.authz.requirePermission(
      userId,
      boardId,
      Permission.UPDATE_BOARD,
    );
    await this.assertNotArchived(boardId);
    return this.prisma.board.update({
      where: { id: boardId },
      data: dto,
    });
  }

  async remove(boardId: number, userId: number) {
    await this.authz.requireMember(boardId, userId);

    const board = await this.prisma.board.findUnique({
      where: { id: boardId },
    });
    if (!board) throw new NotFoundException('看板不存在');
    this.authz.requireOwner(board, userId, '只有看板擁有者才能刪除看板');
    await this.prisma.board.delete({ where: { id: boardId } });
  }

  async archive(boardId: number, userId: number) {
    await this.authz.requirePermission(
      userId,
      boardId,
      Permission.ARCHIVE_BOARD,
    );
    return this.prisma.board.update({
      where: { id: boardId },
      data: { archivedAt: new Date() },
    });
  }

  async restore(boardId: number, userId: number) {
    await this.authz.requirePermission(
      userId,
      boardId,
      Permission.RESTORE_BOARD,
    );
    return this.prisma.board.update({
      where: { id: boardId },
      data: { archivedAt: null },
    });
  }

  // Search / Recent
  /**
   * 搜尋範圍限於使用者是 owner 或 member 的看板，不可跨權限查詢。
   */
  async search(userId: number, query: string) {
    const keyword = query.trim();
    if (!keyword) return [];

    return this.prisma.board.findMany({
      where: {
        boardMembers: { some: { userId } },
        name: { contains: keyword },
        archivedAt: null,
      },
      take: 10,
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, updatedAt: true },
    });
  }

  /**
   * 回傳使用者最近更新的 3 個看板。
   */
  async findRecent(userId: number) {
    return this.prisma.board.findMany({
      where: {
        boardMembers: { some: { userId } },
        archivedAt: null,
      },
      take: 3,
      orderBy: { updatedAt: 'desc' },
      select: { id: true, name: true, updatedAt: true },
    });
  }

  // Helpers
  async assertNotArchived(boardId: number) {
    const board = await this.prisma.board.findUnique({
      where: { id: boardId },
      select: { archivedAt: true },
    });
    if (board?.archivedAt) {
      throw new ForbiddenException('看板已封存，無法執行此操作');
    }
  }
}
