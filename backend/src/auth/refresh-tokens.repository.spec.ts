import { createHash } from 'node:crypto';
import { RefreshTokensRepository } from './refresh-tokens.repository';
import type { PrismaService } from '../prisma/prisma.service';

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

const sha256 = (raw: string) => createHash('sha256').update(raw).digest('hex');

describe('RefreshTokensRepository', () => {
  const now = new Date('2026-12-17T10:00:00.000Z');
  const expiresAt = new Date('2026-12-24T10:00:00.000Z');

  const create = jest.fn();
  const findUnique = jest.fn();
  const updateMany = jest.fn();
  const deleteMany = jest.fn();
  const prisma = {
    refreshToken: { create, findUnique, updateMany, deleteMany },
  } as unknown as PrismaService;
  const repository = new RefreshTokensRepository(prisma);

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
    create.mockReset();
    findUnique.mockReset();
    updateMany.mockReset();
    deleteMany.mockReset();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('save 會以 SHA-256 雜湊儲存 token，而不是明文', async () => {
    await repository.save(7, 'raw-refresh-token', expiresAt);

    expect(create).toHaveBeenCalledWith({
      data: {
        userId: 7,
        tokenHash: sha256('raw-refresh-token'),
        expiresAt,
      },
    });
    expect(sha256('raw-refresh-token')).not.toBe('raw-refresh-token');
  });

  it('findOne 會用 SHA-256 雜湊查詢 token', async () => {
    const record = { userId: 7, revokedAt: null, expiresAt };
    findUnique.mockResolvedValue(record);

    await expect(repository.findOne('raw-refresh-token')).resolves.toBe(record);
    expect(findUnique).toHaveBeenCalledWith({
      where: { tokenHash: sha256('raw-refresh-token') },
      select: { userId: true, revokedAt: true, expiresAt: true },
    });
  });

  it('revokeOne 只撤銷未過期且尚未撤銷的 token', async () => {
    updateMany.mockResolvedValue({ count: 1 });
    findUnique.mockResolvedValue({
      userId: 7,
      revokedAt: now,
      expiresAt,
    });

    await expect(repository.revokeOne('raw-refresh-token')).resolves.toEqual({
      userId: 7,
    });
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        tokenHash: sha256('raw-refresh-token'),
        revokedAt: null,
        expiresAt: { gt: now },
      },
      data: { revokedAt: now },
    });
  });

  it('revokeOne 沒有任何符合條件的 token 時回傳 null', async () => {
    updateMany.mockResolvedValue({ count: 0 });

    await expect(repository.revokeOne('raw-refresh-token')).resolves.toBeNull();
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('deleteAllForUser 會刪除該使用者全部 refresh token', async () => {
    await repository.deleteAllForUser(7);

    expect(deleteMany).toHaveBeenCalledWith({ where: { userId: 7 } });
  });
});
