import { DefaultBoardsService } from './default-boards.service';
import type { PrismaService } from '../prisma/prisma.service';

jest.mock(
  '@/generated/prisma/client',
  () => ({
    BoardRole: { ADMIN: 'ADMIN' },
    Priority: { LOW: 'LOW', MEDIUM: 'MEDIUM', HIGH: 'HIGH' },
  }),
  { virtual: true },
);

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

describe('DefaultBoardsService', () => {
  const boardCreate = jest.fn();
  const transaction = jest.fn((operations: Promise<unknown>[]) =>
    Promise.all(operations),
  );
  const prisma = {
    board: { create: boardCreate },
    $transaction: transaction,
  } as unknown as PrismaService;

  const service = new DefaultBoardsService(prisma);

  interface BoardData {
    name: string;
    ownerId: number;
    boardMembers: { create: { userId: number; role: string } };
    columns: {
      create: Array<{ tasks: { create: Array<Record<string, unknown>> } }>;
    };
  }

  function getBoardData(name: string): BoardData {
    const call = boardCreate.mock.calls.find(
      ([args]) => args.data.name === name,
    );
    if (!call) throw new Error(`找不到看板 ${name}`);
    return call[0].data as BoardData;
  }

  beforeEach(() => {
    boardCreate.mockReset();
    transaction.mockClear();
  });

  it('建立三個含欄位與任務的預設看板', async () => {
    boardCreate.mockResolvedValue({ id: 42 });

    await expect(service.createForUser(7)).resolves.toBe(42);
    expect(boardCreate).toHaveBeenCalledTimes(3);

    const sample = getBoardData('範例看板');
    expect(sample.name).toBe('範例看板');
    expect(sample.ownerId).toBe(7);
    expect(sample.boardMembers.create).toEqual({ userId: 7, role: 'ADMIN' });
    expect(sample.columns.create).toHaveLength(3);
    expect(sample.columns.create[0].tasks.create).toHaveLength(2);
    expect(sample.columns.create[0].tasks.create[0]).toMatchObject({
      title: '建立你的第一個任務',
      createdBy: 7,
      position: 0,
      priority: 'HIGH',
    });
    expect(sample.columns.create[0].tasks.create[0].dueDate).toBeInstanceOf(
      Date,
    );

    const friedChicken = getBoardData('美式炸雞製作流程專案');
    expect(friedChicken.name).toBe('美式炸雞製作流程專案');
    expect(friedChicken.columns.create).toHaveLength(5);
    expect(
      friedChicken.columns.create.map((column) => column.tasks.create.length),
    ).toEqual([2, 2, 2, 2, 2]);

    const hotDog = getBoardData('美式熱狗堡五天製作專案');
    expect(hotDog.name).toBe('美式熱狗堡五天製作專案');
    expect(hotDog.columns.create).toHaveLength(4);
    expect(
      hotDog.columns.create.map(
        (column: { tasks: { create: unknown[] } }) =>
          column.tasks.create.length,
      ),
    ).toEqual([3, 2, 1, 1]);
    expect(hotDog.columns.create[0].tasks.create[0]).toMatchObject({
      title: '食材採購與挑選',
      priority: 'HIGH',
    });
    expect(hotDog.columns.create[0].tasks.create[0].dueDate).toBeInstanceOf(
      Date,
    );
  });

  it('建立失敗時回傳 null，不讓註冊流程失敗', async () => {
    boardCreate.mockRejectedValue(new Error('db down'));
    const loggerSpy = jest
      .spyOn((service as any).logger, 'error')
      .mockImplementation(() => undefined);

    await expect(service.createForUser(7)).resolves.toBeNull();
    expect(loggerSpy).toHaveBeenCalled();
  });
});
