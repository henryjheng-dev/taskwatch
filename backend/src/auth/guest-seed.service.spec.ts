import { GuestSeedService, isGuestEmail } from './guest-seed.service';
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

describe('GuestSeedService', () => {
  const boardCreate = jest.fn();
  const transaction = jest.fn((operations: Promise<unknown>[]) =>
    Promise.all(operations),
  );
  const prisma = {
    board: { create: boardCreate },
    $transaction: transaction,
  } as unknown as PrismaService;

  const service = new GuestSeedService(prisma);

  beforeEach(() => {
    boardCreate.mockReset();
    transaction.mockClear();
  });

  it('正確辨識訪客 Email', () => {
    expect(isGuestEmail('guest-123@guest.taskwatch.local')).toBe(true);
    expect(isGuestEmail('Guest-123@GUEST.TASKWATCH.LOCAL')).toBe(true);
    expect(isGuestEmail('user@example.com')).toBe(false);
  });

  it('建立三個含欄位與任務的範例看板', async () => {
    boardCreate.mockResolvedValue({ id: 42 });

    await expect(service.seed(7)).resolves.toBe(42);
    expect(boardCreate).toHaveBeenCalledTimes(3);

    const sample = boardCreate.mock.calls[0][0].data;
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

    const friedChicken = boardCreate.mock.calls[1][0].data;
    expect(friedChicken.name).toBe('美式炸雞製作流程專案');
    expect(friedChicken.columns.create).toHaveLength(5);
    expect(
      friedChicken.columns.create.map(
        (column: { tasks: { create: unknown[] } }) =>
          column.tasks.create.length,
      ),
    ).toEqual([2, 2, 2, 2, 2]);

    const hotDog = boardCreate.mock.calls[2][0].data;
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

    await expect(service.seed(7)).resolves.toBeNull();
    expect(loggerSpy).toHaveBeenCalled();
  });
});
