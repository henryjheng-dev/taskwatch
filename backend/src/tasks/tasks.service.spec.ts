import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { TasksService } from './tasks.service';
import { Permission } from '../common/authz/permission.enum';
import type { PrismaService } from '../prisma/prisma.service';
import type { BoardsService } from '../boards/boards.service';
import type { ColumnsService } from '../columns/columns.service';
import type { AuthorizationService } from '../common/authz/authorization.service';

jest.mock(
  '@/generated/prisma/client',
  () => ({
    BoardRole: { ADMIN: 'ADMIN', MEMBER: 'MEMBER', GUEST: 'GUEST' },
    AuthProvider: { EMAIL: 'EMAIL', GOOGLE: 'GOOGLE' },
    Priority: { LOW: 'LOW', MEDIUM: 'MEDIUM', HIGH: 'HIGH' },
  }),
  { virtual: true },
);

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

interface FakeTask {
  id: number;
  columnId: number;
  position: number;
}

interface FakeColumn {
  id: number;
  boardId: number;
}

const makeTasks = (
  columnId: number,
  entries: Array<[id: number, position: number]>,
): FakeTask[] => entries.map(([id, position]) => ({ id, columnId, position }));

const columnState = (tasks: FakeTask[], columnId: number) =>
  tasks
    .filter((task) => task.columnId === columnId)
    .sort((a, b) => a.position - b.position || a.id - b.id)
    .map(({ id, position }) => ({ id, position }));

async function captureError(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('預期會拋出錯誤，但 Promise 成功解析');
}

function createHarness({
  tasks,
  columns = [],
}: {
  tasks: FakeTask[];
  columns?: FakeColumn[];
}) {
  const dbTasks = tasks.map((task) => ({ ...task }));
  const dbColumns = [...columns];
  for (const task of dbTasks) {
    if (!dbColumns.some((column) => column.id === task.columnId)) {
      dbColumns.push({ id: task.columnId, boardId: 1 });
    }
  }

  const updateCalls: Array<{
    id: number;
    columnId: number;
    position: number;
  }> = [];

  const tx = {
    task: {
      findMany: jest.fn(({ where }: { where: { columnId: number } }) =>
        dbTasks
          .filter((task) => task.columnId === where.columnId)
          .sort((a, b) => a.position - b.position || a.id - b.id)
          .map((task) => ({ ...task })),
      ),
      update: jest.fn(
        ({
          where,
          data,
        }: {
          where: { id: number };
          data: { columnId: number; position: number };
        }) => {
          const index = dbTasks.findIndex((task) => task.id === where.id);
          if (index === -1) throw new Error(`Task ${where.id} not found`);

          const collides = dbTasks.some(
            (task, i) =>
              i !== index &&
              task.columnId === data.columnId &&
              task.position === data.position,
          );
          if (collides) {
            throw new Error(
              `Unique constraint failed on (columnId=${data.columnId}, position=${data.position})`,
            );
          }

          dbTasks[index] = { ...dbTasks[index], ...data };
          updateCalls.push({ id: where.id, ...data });
          return { ...dbTasks[index] };
        },
      ),
      findUniqueOrThrow: jest.fn(({ where }: { where: { id: number } }) => {
        const task = dbTasks.find((item) => item.id === where.id);
        if (!task) throw new Error(`Task ${where.id} not found`);
        return { ...task };
      }),
    },
  };

  const taskFindUnique = jest.fn(({ where }: { where: { id: number } }) => {
    const task = dbTasks.find((item) => item.id === where.id);
    if (!task) return null;
    const column = dbColumns.find((item) => item.id === task.columnId);
    return { ...task, column: { boardId: column?.boardId ?? 1 } };
  });

  const transaction = jest.fn(
    async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx),
  );

  const prisma = {
    task: { findUnique: taskFindUnique },
    $transaction: transaction,
  } as unknown as PrismaService;

  const boardsService = {
    assertNotArchived: jest.fn().mockResolvedValue(undefined),
  };
  const columnsService = {
    assertColumnBelongsToBoard: jest.fn().mockResolvedValue(undefined),
  };
  const authz = {
    requirePermission: jest.fn().mockResolvedValue(undefined),
  };

  const service = new TasksService(
    prisma,
    boardsService as unknown as BoardsService,
    columnsService as unknown as ColumnsService,
    authz as unknown as AuthorizationService,
  );

  return {
    service,
    dbTasks,
    updateCalls,
    transaction,
    taskFindUnique,
    txTaskFindMany: tx.task.findMany,
    boardsService,
    columnsService,
    authz,
  };
}

describe('TasksService.move', () => {
  const userId = 7;

  it('同欄拖到最前會重排整欄，並先以負數暫存再寫入最終位置', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [
        [1, 0],
        [2, 1],
        [3, 2],
      ]),
    });

    const result = await harness.service.move(3, userId, { position: 0 });

    expect(columnState(harness.dbTasks, 10)).toEqual([
      { id: 3, position: 0 },
      { id: 1, position: 1 },
      { id: 2, position: 2 },
    ]);
    expect(result).toMatchObject({ id: 3, columnId: 10, position: 0 });
    expect(harness.authz.requirePermission).toHaveBeenCalledWith(
      userId,
      1,
      Permission.MOVE_TASK,
    );
    expect(
      harness.columnsService.assertColumnBelongsToBoard,
    ).not.toHaveBeenCalled();
    expect(
      harness.updateCalls.slice(0, 3).every((call) => call.position < 0),
    ).toBe(true);
    expect(harness.updateCalls.slice(3).map((call) => call.position)).toEqual([
      0, 1, 2,
    ]);
  });

  it('同欄拖到中間會插入指定位置並保持其餘順序', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [
        [1, 0],
        [2, 1],
        [3, 2],
      ]),
    });

    const result = await harness.service.move(1, userId, { position: 1 });

    expect(columnState(harness.dbTasks, 10)).toEqual([
      { id: 2, position: 0 },
      { id: 1, position: 1 },
      { id: 3, position: 2 },
    ]);
    expect(result).toMatchObject({ id: 1, columnId: 10, position: 1 });
  });

  it('同欄拖到最後（position 等於上限）會成功', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [
        [1, 0],
        [2, 1],
        [3, 2],
      ]),
    });

    const result = await harness.service.move(1, userId, { position: 2 });

    expect(columnState(harness.dbTasks, 10)).toEqual([
      { id: 2, position: 0 },
      { id: 3, position: 1 },
      { id: 1, position: 2 },
    ]);
    expect(result).toMatchObject({ id: 1, columnId: 10, position: 2 });
  });

  it('同欄拖到原位時會把跳號 position 正規化為 0..n-1', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [
        [1, 0],
        [2, 2],
        [3, 5],
      ]),
    });

    const result = await harness.service.move(2, userId, { position: 1 });

    expect(columnState(harness.dbTasks, 10)).toEqual([
      { id: 1, position: 0 },
      { id: 2, position: 1 },
      { id: 3, position: 2 },
    ]);
    expect(result).toMatchObject({ id: 2, columnId: 10, position: 1 });
  });

  it('跨欄移到空欄時，來源欄重編號、目標欄從 0 開始', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [
        [1, 0],
        [2, 1],
      ]),
      columns: [{ id: 20, boardId: 1 }],
    });

    const result = await harness.service.move(1, userId, {
      targetColumnId: 20,
      position: 0,
    });

    expect(columnState(harness.dbTasks, 10)).toEqual([{ id: 2, position: 0 }]);
    expect(columnState(harness.dbTasks, 20)).toEqual([{ id: 1, position: 0 }]);
    expect(result).toMatchObject({ id: 1, columnId: 20, position: 0 });
    expect(
      harness.columnsService.assertColumnBelongsToBoard,
    ).toHaveBeenCalledWith(20, 1);
  });

  it('跨欄移到非空欄最前會插入目標欄開頭', async () => {
    const harness = createHarness({
      tasks: [
        ...makeTasks(10, [
          [1, 0],
          [2, 1],
        ]),
        ...makeTasks(20, [
          [3, 0],
          [4, 1],
        ]),
      ],
      columns: [{ id: 20, boardId: 1 }],
    });

    const result = await harness.service.move(2, userId, {
      targetColumnId: 20,
      position: 0,
    });

    expect(columnState(harness.dbTasks, 10)).toEqual([{ id: 1, position: 0 }]);
    expect(columnState(harness.dbTasks, 20)).toEqual([
      { id: 2, position: 0 },
      { id: 3, position: 1 },
      { id: 4, position: 2 },
    ]);
    expect(result).toMatchObject({ id: 2, columnId: 20, position: 0 });
  });

  it('跨欄移到非空欄中間會插入指定位置', async () => {
    const harness = createHarness({
      tasks: [
        ...makeTasks(10, [
          [1, 0],
          [2, 1],
        ]),
        ...makeTasks(20, [
          [3, 0],
          [4, 1],
        ]),
      ],
      columns: [{ id: 20, boardId: 1 }],
    });

    const result = await harness.service.move(2, userId, {
      targetColumnId: 20,
      position: 1,
    });

    expect(columnState(harness.dbTasks, 10)).toEqual([{ id: 1, position: 0 }]);
    expect(columnState(harness.dbTasks, 20)).toEqual([
      { id: 3, position: 0 },
      { id: 2, position: 1 },
      { id: 4, position: 2 },
    ]);
    expect(result).toMatchObject({ id: 2, columnId: 20, position: 1 });
  });

  it('跨欄移到非空欄最後會插入目標欄結尾', async () => {
    const harness = createHarness({
      tasks: [
        ...makeTasks(10, [
          [1, 0],
          [2, 1],
        ]),
        ...makeTasks(20, [
          [3, 0],
          [4, 1],
        ]),
      ],
      columns: [{ id: 20, boardId: 1 }],
    });

    const result = await harness.service.move(2, userId, {
      targetColumnId: 20,
      position: 2,
    });

    expect(columnState(harness.dbTasks, 10)).toEqual([{ id: 1, position: 0 }]);
    expect(columnState(harness.dbTasks, 20)).toEqual([
      { id: 3, position: 0 },
      { id: 4, position: 1 },
      { id: 2, position: 2 },
    ]);
    expect(result).toMatchObject({ id: 2, columnId: 20, position: 2 });
  });

  it('targetColumnId 為 0 時仍會驗證目標欄所屬看板', async () => {
    const harness = createHarness({
      tasks: [
        ...makeTasks(10, [
          [1, 0],
          [2, 1],
        ]),
        ...makeTasks(0, [[3, 0]]),
      ],
      columns: [{ id: 0, boardId: 1 }],
    });

    const result = await harness.service.move(1, userId, {
      targetColumnId: 0,
      position: 0,
    });

    expect(
      harness.columnsService.assertColumnBelongsToBoard,
    ).toHaveBeenCalledWith(0, 1);
    expect(columnState(harness.dbTasks, 10)).toEqual([{ id: 2, position: 0 }]);
    expect(columnState(harness.dbTasks, 0)).toEqual([
      { id: 1, position: 0 },
      { id: 3, position: 1 },
    ]);
    expect(result).toMatchObject({ id: 1, columnId: 0, position: 0 });
  });

  it('同欄舊資料有重複 position 時會依 (position, id) 排序並重新編號', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [
        [2, 0],
        [1, 0],
        [3, 1],
      ]),
    });

    const result = await harness.service.move(3, userId, { position: 2 });

    expect(columnState(harness.dbTasks, 10)).toEqual([
      { id: 1, position: 0 },
      { id: 2, position: 1 },
      { id: 3, position: 2 },
    ]);
    expect(result).toMatchObject({ id: 3, columnId: 10, position: 2 });
  });

  it('目標欄舊資料有重複 position 時，跨欄移動後仍會唯一且連續', async () => {
    const harness = createHarness({
      tasks: [
        ...makeTasks(10, [
          [1, 0],
          [2, 1],
        ]),
        ...makeTasks(20, [
          [3, 0],
          [4, 0],
          [5, 1],
        ]),
      ],
      columns: [{ id: 20, boardId: 1 }],
    });

    const result = await harness.service.move(1, userId, {
      targetColumnId: 20,
      position: 1,
    });

    expect(columnState(harness.dbTasks, 10)).toEqual([{ id: 2, position: 0 }]);
    expect(columnState(harness.dbTasks, 20)).toEqual([
      { id: 3, position: 0 },
      { id: 1, position: 1 },
      { id: 4, position: 2 },
      { id: 5, position: 3 },
    ]);
    expect(result).toMatchObject({ id: 1, columnId: 20, position: 1 });
  });

  it('position 超出欄位範圍時回 400，且不更新任何任務', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [
        [1, 0],
        [2, 1],
      ]),
    });

    const error = await captureError(
      harness.service.move(1, userId, { position: 2 }),
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe('position 超出欄位範圍');
    expect(harness.updateCalls).toHaveLength(0);
  });

  it('直接傳入負數 position 時回 400，且不更新任何任務', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [
        [1, 0],
        [2, 1],
      ]),
    });

    const error = await captureError(
      harness.service.move(1, userId, { position: -1 }),
    );

    expect(error).toBeInstanceOf(BadRequestException);
    expect((error as Error).message).toBe('position 超出欄位範圍');
    expect(harness.updateCalls).toHaveLength(0);
  });

  it('任務不存在時回 404，且不進入 transaction', async () => {
    const harness = createHarness({ tasks: [] });

    const error = await captureError(
      harness.service.move(999, userId, { position: 0 }),
    );

    expect(error).toBeInstanceOf(NotFoundException);
    expect(harness.authz.requirePermission).not.toHaveBeenCalled();
    expect(harness.transaction).not.toHaveBeenCalled();
  });

  it('沒有 MOVE_TASK 權限時會往外拋錯，且不進入 transaction', async () => {
    const harness = createHarness({ tasks: makeTasks(10, [[1, 0]]) });
    harness.authz.requirePermission.mockRejectedValueOnce(
      new ForbiddenException('您沒有權限執行此操作'),
    );

    const error = await captureError(
      harness.service.move(1, userId, { position: 0 }),
    );

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(harness.authz.requirePermission).toHaveBeenCalledWith(
      userId,
      1,
      Permission.MOVE_TASK,
    );
    expect(harness.boardsService.assertNotArchived).not.toHaveBeenCalled();
    expect(harness.transaction).not.toHaveBeenCalled();
  });

  it('看板已封存時會往外拋錯，且不進入 transaction', async () => {
    const harness = createHarness({ tasks: makeTasks(10, [[1, 0]]) });
    harness.boardsService.assertNotArchived.mockRejectedValueOnce(
      new ForbiddenException('看板已封存'),
    );

    const error = await captureError(
      harness.service.move(1, userId, { position: 0 }),
    );

    expect(error).toBeInstanceOf(ForbiddenException);
    expect(harness.boardsService.assertNotArchived).toHaveBeenCalledWith(1);
    expect(harness.transaction).not.toHaveBeenCalled();
  });

  it('目標欄不屬於同看板時會往外拋錯，且不進入 transaction', async () => {
    const harness = createHarness({
      tasks: makeTasks(10, [[1, 0]]),
      columns: [{ id: 20, boardId: 2 }],
    });
    harness.columnsService.assertColumnBelongsToBoard.mockRejectedValueOnce(
      new NotFoundException('欄位不存在或屬於其他看板'),
    );

    const error = await captureError(
      harness.service.move(1, userId, { targetColumnId: 20, position: 0 }),
    );

    expect(error).toBeInstanceOf(NotFoundException);
    expect(
      harness.columnsService.assertColumnBelongsToBoard,
    ).toHaveBeenCalledWith(20, 1);
    expect(harness.transaction).not.toHaveBeenCalled();
  });
});
