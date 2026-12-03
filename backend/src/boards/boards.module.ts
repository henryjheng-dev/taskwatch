import { Module } from '@nestjs/common';
import { BoardsService } from './boards.service';
import { BoardMembersService } from './board-members.service';
import { BoardsController } from './boards.controller';
import { PrismaModule } from '../prisma/prisma.module';
import { AuthorizationModule } from '../common/authz/authorization.module';

@Module({
  imports: [PrismaModule, AuthorizationModule],
  controllers: [BoardsController],
  providers: [BoardsService, BoardMembersService],
  exports: [BoardsService],
})
export class BoardsModule {}
