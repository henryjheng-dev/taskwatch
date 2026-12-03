import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BoardsService } from '../boards/boards.service';
import { AuthorizationService } from '../common/authz/authorization.service';
import { Permission } from '../common/authz/permission.enum';
import { CreateColumnDto } from './dto/create-column.dto';
import { UpdateColumnDto } from './dto/update-column.dto';
import { ReorderColumnsDto } from './dto/reorder-columns.dto';

@Injectable()
export class ColumnsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly boardsService: BoardsService,
    private readonly authz: AuthorizationService,
  ) {}

  async create(boardId: number, userId: number, dto: CreateColumnDto) {
    await this.authz.requirePermission(
      userId,
      boardId,
      Permission.CREATE_COLUMN,
    );
    await this.boardsService.assertNotArchived(boardId);

    let position = dto.position;
    if (position === undefined) {
      const { _max } = await this.prisma.column.aggregate({
        where: { boardId },
        _max: { position: true },
      });
      // 用 max + 1 而非 count，避免刪除中間欄位後新 position 與現有值重複
      position = (_max.position ?? -1) + 1;
    }

    return this.prisma.column.create({
      data: { boardId, name: dto.name, position },
    });
  }

  async update(
    boardId: number,
    columnId: number,
    userId: number,
    dto: UpdateColumnDto,
  ) {
    await this.authz.requirePermission(
      userId,
      boardId,
      Permission.UPDATE_COLUMN,
    );
    await this.boardsService.assertNotArchived(boardId);
    await this.assertColumnBelongsToBoard(columnId, boardId);

    return this.prisma.column.update({
      where: { id: columnId },
      data: dto,
    });
  }

  async reorder(boardId: number, userId: number, dto: ReorderColumnsDto) {
    await this.authz.requirePermission(
      userId,
      boardId,
      Permission.REORDER_COLUMNS,
    );
    await this.boardsService.assertNotArchived(boardId);

    await this.prisma.$transaction(async (tx) => {
      const boardColumns = await tx.column.findMany({
        where: { boardId },
        select: { id: true },
      });
      const validIds = new Set(boardColumns.map((c) => c.id));
      const payloadIds = dto.columns.map((c) => c.id);

      if (new Set(payloadIds).size !== payloadIds.length) {
        throw new BadRequestException('排序清單包含重複的欄位');
      }
      if (payloadIds.length !== validIds.size) {
        throw new BadRequestException('排序清單必須包含看板的所有欄位');
      }
      for (const id of payloadIds) {
        if (!validIds.has(id)) {
          throw new NotFoundException('欄位不屬於此看板');
        }
      }

      await Promise.all(
        dto.columns.map(({ id, position }) =>
          tx.column.update({
            where: { id },
            data: { position },
          }),
        ),
      );
    });
  }

  async remove(boardId: number, columnId: number, userId: number) {
    await this.authz.requirePermission(
      userId,
      boardId,
      Permission.DELETE_COLUMN,
    );
    await this.boardsService.assertNotArchived(boardId);
    await this.assertColumnBelongsToBoard(columnId, boardId);

    await this.prisma.column.delete({ where: { id: columnId } });
  }

  // Helper
  /**
   * 防止跨看板操作：確認 column 確實屬於指定的 board。
   */
  async assertColumnBelongsToBoard(columnId: number, boardId: number) {
    const column = await this.prisma.column.findFirst({
      where: { id: columnId, boardId },
    });
    if (!column) throw new NotFoundException('欄位不存在');
    return column;
  }
}
