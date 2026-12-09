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

describe('AuthService 訪客註冊', () => {
  const userCreate = jest.fn();
  const refreshSave = jest.fn();
  const guestSeed = jest.fn();
  const signAsync = jest.fn().mockResolvedValue('access-token');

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
    jest.clearAllMocks();

    service = new AuthService(
      { user: { create: userCreate } } as any,
      { save: refreshSave } as any,
      { signAsync } as any,
      { getOrThrow: configGetOrThrow } as any,
      {} as any,
      { seed: guestSeed } as any,
    );
  });

  it('訪客 Email 註冊後會建立範例看板', async () => {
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

    expect(guestSeed).toHaveBeenCalledWith(1);
  });

  it('一般 Email 註冊不會建立範例看板', async () => {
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

    expect(guestSeed).not.toHaveBeenCalled();
  });
});
