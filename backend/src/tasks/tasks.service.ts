import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BoardsService } from '../boards/boards.service';
import { ColumnsService } from '../columns/columns.service';
import { AuthorizationService } from '../common/authz/authorization.service';
import { Permission } from '../common/authz/permission.enum';
import { BoardRole } from '@/generated/prisma/client';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { MoveTaskDto } from './dto/move-task.dto';

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly boardsService: BoardsService,
    private readonly columnsService: ColumnsService,
    private readonly authz: AuthorizationService,
  ) {}

  // Task
  async create(
    boardId: number,
    columnId: number,
    userId: number,
    dto: CreateTaskDto,
  ) {
    await this.authz.requirePermission(userId, boardId, Permission.CREATE_TASK);
    await this.boardsService.assertNotArchived(boardId);
    await this.columnsService.assertColumnBelongsToBoard(columnId, boardId);

    let position = dto.position;
    if (position === undefined) {
      const { _max } = await this.prisma.task.aggregate({
        where: { columnId },
        _max: { position: true },
      });
      // 用 max + 1 而非 count，避免刪除中間任務後新 position 與現有值重複
      position = (_max.position ?? -1) + 1;
    }

    return this.prisma.task.create({
      data: {
        columnId,
        createdBy: userId,
        title: dto.title,
        description: dto.description,
        priority: dto.priority,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
        position,
      },
    });
  }

  async update(taskId: number, userId: number, dto: UpdateTaskDto) {
    const task = await this.getTaskWithBoard(taskId);
    const boardId = task.column.boardId;
    await this.authz.requirePermission(userId, boardId, Permission.UPDATE_TASK);
    await this.boardsService.assertNotArchived(boardId);

    return this.prisma.task.update({
      where: { id: taskId },
      data: {
        ...dto,
        dueDate:
          dto.dueDate !== undefined
            ? dto.dueDate === null
              ? null
              : new Date(dto.dueDate)
            : undefined,
      },
    });
  }

  async remove(taskId: number, userId: number) {
    const task = await this.getTaskWithBoard(taskId);
    const boardId = task.column.boardId;
    const member = await this.authz.requireMember(boardId, userId);
    await this.boardsService.assertNotArchived(boardId);

    if (member.role === BoardRole.GUEST) {
      throw new ForbiddenException('訪客無法刪除任務');
    }

    this.authz.requireCreatorOrAdmin(
      task,
      member,
      Permission.DELETE_TASK,
      '只有 ADMIN 或任務建立者才能刪除任務',
    );

    await this.prisma.task.delete({ where: { id: taskId } });
  }

  /**
   * targetColumnId 未傳代表只調整同欄位的 position。
   */
  async move(taskId: number, userId: number, dto: MoveTaskDto) {
    const task = await this.getTaskWithBoard(taskId);
    const boardId = task.column.boardId;
    await this.authz.requirePermission(userId, boardId, Permission.MOVE_TASK);
    await this.boardsService.assertNotArchived(boardId);

    const targetColumnId = dto.targetColumnId ?? task.columnId;

    // 若移動到不同欄位，確認目標欄位屬於同一看板。
    // 用 != null 而非 truthy，避免 targetColumnId = 0 被跳過驗證後直接寫入 DB。
    if (dto.targetColumnId != null && dto.targetColumnId !== task.columnId) {
      await this.columnsService.assertColumnBelongsToBoard(
        dto.targetColumnId,
        boardId,
      );
    }

    return this.prisma.task.update({
      where: { id: taskId },
      data: { columnId: targetColumnId, position: dto.position },
    });
  }

  // Helper

  private async getTaskWithBoard(taskId: number) {
    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: { column: { select: { boardId: true } } },
    });
    if (!task) throw new NotFoundException('任務不存在');
    return task;
  }
}
