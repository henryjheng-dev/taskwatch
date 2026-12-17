import { UnauthorizedException } from '@nestjs/common';
import { AuthService } from './auth.service';

jest.mock(
  '@/generated/prisma/client',
  () => ({
    AuthProvider: { EMAIL: 'EMAIL', GOOGLE: 'GOOGLE' },
    BoardRole: { ADMIN: 'ADMIN' },
    Priority: { LOW: 'LOW', MEDIUM: 'MEDIUM', HIGH: 'HIGH' },
    Prisma: {
      PrismaClientKnownRequestError: class PrismaClientKnownRequestError extends Error {
        code: string;

        constructor(message: string, options?: { code?: string }) {
          super(message);
          this.code = options?.code ?? '';
        }
      },
    },
  }),
  { virtual: true },
);

jest.mock('../prisma/prisma.service', () => ({
  PrismaService: class PrismaService {},
}));

jest.mock('bcrypt', () => ({
  hash: jest.fn().mockResolvedValue('hashed-password'),
  compare: jest.fn(),
}));

describe('AuthService 預設看板', () => {
  const userCreate = jest.fn();
  const userFindUnique = jest.fn();
  const userUpdate = jest.fn();
  const refreshSave = jest.fn();
  const defaultBoards = jest.fn();
  const googleVerify = jest.fn();
  const signAsync = jest.fn().mockResolvedValue('access-token');

  const configGetOrThrow = jest.fn((key: string) => {
    const values: Record<string, string> = {
      JWT_SECRET: 'secret',
      JWT_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
      GOOGLE_CLIENT_ID: 'client-id',
    };
    return values[key];
  });

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();

    service = new AuthService(
      {
        user: {
          create: userCreate,
          findUnique: userFindUnique,
          update: userUpdate,
        },
      } as any,
      { save: refreshSave } as any,
      { signAsync } as any,
      { getOrThrow: configGetOrThrow } as any,
      { verifyIdToken: googleVerify } as any,
      { createForUser: defaultBoards } as any,
    );
  });

  it('一般 Email 註冊後會建立預設看板', async () => {
    userCreate.mockResolvedValue({
      id: 2,
      name: 'User',
      email: 'user@example.com',
    });

    await service.register({
      name: 'User',
      email: 'user@example.com',
      password: 'password123',
    });

    expect(defaultBoards).toHaveBeenCalledWith(2);
  });

  it('訪客 Email 註冊後會建立預設看板', async () => {
    userCreate.mockResolvedValue({
      id: 1,
      name: '訪客',
      email: 'guest-1@guest.taskwatch.local',
    });

    await service.register({
      name: '訪客',
      email: 'guest-1@guest.taskwatch.local',
      password: 'password123',
    });

    expect(defaultBoards).toHaveBeenCalledWith(1);
  });

  it('Google 新帳號第一次登入會建立預設看板', async () => {
    googleVerify.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-1',
        email: 'google@example.com',
        name: 'Google User',
      }),
    });
    userFindUnique.mockResolvedValue(null);
    userCreate.mockResolvedValue({
      id: 6,
      name: 'Google User',
      email: 'google@example.com',
    });

    await service.googleLogin({ credential: 'token' });

    expect(userCreate).toHaveBeenCalled();
    expect(defaultBoards).toHaveBeenCalledWith(6);
  });

  it('Google 既有帳號登入不會重複建立預設看板', async () => {
    googleVerify.mockResolvedValue({
      getPayload: () => ({
        sub: 'google-1',
        email: 'google@example.com',
        name: 'Google User',
      }),
    });
    userFindUnique.mockResolvedValue({
      id: 5,
      name: 'Google User',
      email: 'google@example.com',
      authProvider: 'GOOGLE',
      googleId: null,
    });

    await service.googleLogin({ credential: 'token' });

    expect(userUpdate).toHaveBeenCalledWith({
      where: { id: 5 },
      data: { googleId: 'google-1' },
    });
    expect(userCreate).not.toHaveBeenCalled();
    expect(defaultBoards).not.toHaveBeenCalled();
  });
});

describe('AuthService.refreshTokens', () => {
  const now = new Date('2026-12-17T10:00:00.000Z');
  const future = new Date(now.getTime() + 60_000);

  const userFindUniqueOrThrow = jest.fn();
  const revokeOne = jest.fn();
  const findOne = jest.fn();
  const deleteAllForUser = jest.fn();
  const refreshSave = jest.fn();
  const signAsync = jest.fn();

  const configGetOrThrow = jest.fn((key: string) => {
    const values: Record<string, string> = {
      JWT_SECRET: 'secret',
      JWT_EXPIRES_IN: '15m',
      JWT_REFRESH_EXPIRES_IN: '7d',
    };
    return values[key];
  });

  let service: AuthService;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(now);
    userFindUniqueOrThrow.mockReset();
    revokeOne.mockReset();
    findOne.mockReset();
    deleteAllForUser.mockReset();
    refreshSave.mockReset();
    signAsync.mockReset();

    userFindUniqueOrThrow.mockResolvedValue({
      id: 7,
      name: 'User',
      email: 'user@example.com',
    });
    refreshSave.mockResolvedValue(undefined);
    deleteAllForUser.mockResolvedValue(undefined);
    signAsync.mockResolvedValue('access-token');

    service = new AuthService(
      { user: { findUniqueOrThrow: userFindUniqueOrThrow } } as any,
      { revokeOne, findOne, deleteAllForUser, save: refreshSave } as any,
      { signAsync } as any,
      { getOrThrow: configGetOrThrow } as any,
      { verifyIdToken: jest.fn() } as any,
      { createForUser: jest.fn() } as any,
    );
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('正常輪替會發一組新 token 並儲存新 refresh token', async () => {
    revokeOne.mockResolvedValue({ userId: 7 });

    const result = await service.refreshTokens('old-refresh-token');

    expect(revokeOne).toHaveBeenCalledWith('old-refresh-token');
    expect(findOne).not.toHaveBeenCalled();
    expect(deleteAllForUser).not.toHaveBeenCalled();
    expect(signAsync).toHaveBeenCalledWith(
      { sub: 7, email: 'user@example.com' },
      { secret: 'secret', expiresIn: '15m' },
    );
    expect(refreshSave).toHaveBeenCalledTimes(1);

    const [savedUserId, savedToken, expiresAt] = refreshSave.mock.calls[0];
    expect(savedUserId).toBe(7);
    expect(savedToken).toBe(result.refreshToken);
    expect(savedToken).toMatch(/^[0-9a-f]{80}$/);
    expect(savedToken).not.toBe('old-refresh-token');
    expect(expiresAt).toEqual(
      new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000),
    );
    expect(result).toEqual({
      accessToken: 'access-token',
      refreshToken: savedToken,
      user: { id: 7, name: 'User', email: 'user@example.com' },
    });
  });

  it('token 不存在時回 401，且不簽發或儲存新 token', async () => {
    revokeOne.mockResolvedValue(null);
    findOne.mockResolvedValue(null);

    const error = await service
      .refreshTokens('missing-token')
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as Error).message).toBe('Refresh Token 無效或已過期');
    expect(deleteAllForUser).not.toHaveBeenCalled();
    expect(signAsync).not.toHaveBeenCalled();
    expect(refreshSave).not.toHaveBeenCalled();
  });

  it('token 已過期（expiresAt 等於現在）時回 401，不刪除其他 session', async () => {
    revokeOne.mockResolvedValue(null);
    findOne.mockResolvedValue({
      userId: 7,
      revokedAt: null,
      expiresAt: new Date(now.getTime()),
    });

    const error = await service
      .refreshTokens('expired-token')
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as Error).message).toBe('Refresh Token 無效或已過期');
    expect(deleteAllForUser).not.toHaveBeenCalled();
    expect(signAsync).not.toHaveBeenCalled();
    expect(refreshSave).not.toHaveBeenCalled();
  });

  it('撤銷距今 5 秒仍在寬限期內時重發一組 token', async () => {
    revokeOne.mockResolvedValue(null);
    findOne.mockResolvedValue({
      userId: 7,
      revokedAt: new Date(now.getTime() - 5_000),
      expiresAt: future,
    });

    const result = await service.refreshTokens('rotated-token');

    expect(findOne).toHaveBeenCalledWith('rotated-token');
    expect(deleteAllForUser).not.toHaveBeenCalled();
    expect(refreshSave).toHaveBeenCalledTimes(1);
    expect(result.accessToken).toBe('access-token');
    expect(result.refreshToken).toMatch(/^[0-9a-f]{80}$/);
  });

  it('撤銷距今剛好 10 秒仍在寬限期內', async () => {
    revokeOne.mockResolvedValue(null);
    findOne.mockResolvedValue({
      userId: 7,
      revokedAt: new Date(now.getTime() - 10_000),
      expiresAt: future,
    });

    await expect(
      service.refreshTokens('boundary-token'),
    ).resolves.toMatchObject({ accessToken: 'access-token' });
    expect(deleteAllForUser).not.toHaveBeenCalled();
    expect(refreshSave).toHaveBeenCalledTimes(1);
  });

  it('撤銷距今超過 10 秒視為重用：刪除全部 session 並回 401', async () => {
    revokeOne.mockResolvedValue(null);
    findOne.mockResolvedValue({
      userId: 7,
      revokedAt: new Date(now.getTime() - 10_001),
      expiresAt: future,
    });

    const error = await service
      .refreshTokens('reused-token')
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as Error).message).toBe('Refresh Token 無效或已過期');
    expect(deleteAllForUser).toHaveBeenCalledWith(7);
    expect(signAsync).not.toHaveBeenCalled();
    expect(refreshSave).not.toHaveBeenCalled();
  });

  it('token 未撤銷卻無法輪替時只回 401，不刪除其他 session', async () => {
    revokeOne.mockResolvedValue(null);
    findOne.mockResolvedValue({
      userId: 7,
      revokedAt: null,
      expiresAt: future,
    });

    const error = await service
      .refreshTokens('unexpected-token')
      .catch((err: unknown) => err);

    expect(error).toBeInstanceOf(UnauthorizedException);
    expect((error as Error).message).toBe('Refresh Token 無效或已過期');
    expect(deleteAllForUser).not.toHaveBeenCalled();
    expect(signAsync).not.toHaveBeenCalled();
    expect(refreshSave).not.toHaveBeenCalled();
  });
});
