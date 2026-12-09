import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthService } from './auth.service';
import { DefaultBoardsService } from './default-boards.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { PrismaModule } from '../prisma/prisma.module';
import { RefreshTokensRepository } from './refresh-tokens.repository';
import { OAuth2Client } from 'google-auth-library';

@Module({
  imports: [
    PrismaModule,
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_SECRET'),
      }),
    }),
  ],
  providers: [
    AuthService,
    DefaultBoardsService,
    RefreshTokensRepository,
    JwtStrategy,
    {
      provide: OAuth2Client,
      inject: [ConfigService],
      useFactory: (configService: ConfigService) =>
        new OAuth2Client(configService.getOrThrow<string>('GOOGLE_CLIENT_ID')),
    },
  ],
  controllers: [AuthController],
})
export class AuthModule {}
