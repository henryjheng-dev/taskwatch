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
