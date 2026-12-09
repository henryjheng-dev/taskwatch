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
  const prisma = {
    board: { create: boardCreate },
  } as unknown as PrismaService;

  const service = new GuestSeedService(prisma);

  beforeEach(() => {
    boardCreate.mockReset();
  });

  it('正確辨識訪客 Email', () => {
    expect(isGuestEmail('guest-123@guest.taskwatch.local')).toBe(true);
    expect(isGuestEmail('Guest-123@GUEST.TASKWATCH.LOCAL')).toBe(true);
    expect(isGuestEmail('user@example.com')).toBe(false);
  });

  it('建立含欄位與任務的範例看板', async () => {
    boardCreate.mockResolvedValue({ id: 42 });

    await expect(service.seed(7)).resolves.toBe(42);
    expect(boardCreate).toHaveBeenCalledTimes(1);

    const data = boardCreate.mock.calls[0][0].data;
    expect(data.name).toBe('範例看板');
    expect(data.ownerId).toBe(7);
    expect(data.boardMembers.create).toEqual({ userId: 7, role: 'ADMIN' });
    expect(data.columns.create).toHaveLength(3);
    expect(data.columns.create[0].tasks.create).toHaveLength(3);
    expect(data.columns.create[0].tasks.create[0]).toMatchObject({
      title: '建立你的第一個任務',
      createdBy: 7,
      position: 0,
      priority: 'HIGH',
    });
    expect(data.columns.create[0].tasks.create[0].dueDate).toBeInstanceOf(Date);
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
