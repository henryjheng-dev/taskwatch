import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import type { AuthRequest } from '../auth/interface';
import { BoardsService } from './boards.service';
import { BoardMembersService } from './board-members.service';
import { CreateBoardDto } from './dto/create-board.dto';
import { UpdateBoardDto } from './dto/update-board.dto';
import { AddMemberDto } from './dto/add-member.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';

@UseGuards(JwtAuthGuard)
@Controller('boards')
export class BoardsController {
  constructor(
    private readonly boardsService: BoardsService,
    private readonly boardMembersService: BoardMembersService,
  ) {}

  // Board
  @Post()
  @HttpCode(HttpStatus.CREATED)
  create(@Req() req: AuthRequest, @Body() dto: CreateBoardDto) {
    return this.boardsService.create(req.user.id, dto);
  }

  @Get()
  findAll(@Req() req: AuthRequest): Promise<any> {
    return this.boardsService.findAll(req.user.id);
  }

  @Get('archived')
  findArchived(@Req() req: AuthRequest) {
    return this.boardsService.findArchived(req.user.id);
  }

  @Get('recent')
  findRecent(@Req() req: AuthRequest) {
    return this.boardsService.findRecent(req.user.id);
  }

  @Get('search')
  search(@Req() req: AuthRequest, @Query('q') query: string) {
    return this.boardsService.search(req.user.id, query ?? '');
  }

  @Get(':id')
  findOne(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.boardsService.findOne(id, req.user.id);
  }

  @Patch(':id')
  update(
    @Req() req: AuthRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateBoardDto,
  ) {
    return this.boardsService.update(id, req.user.id, dto);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.boardsService.remove(id, req.user.id);
  }

  @Patch(':id/archive')
  archive(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.boardsService.archive(id, req.user.id);
  }

  @Patch(':id/restore')
  restore(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.boardsService.restore(id, req.user.id);
  }

  // Members
  @Get(':id/members/search')
  searchUsers(
    @Req() req: AuthRequest,
    @Param('id', ParseIntPipe) id: number,
    @Query('q') query: string,
  ) {
    return this.boardMembersService.searchUsers(id, req.user.id, query ?? '');
  }

  @Get(':id/members')
  findMembers(@Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.boardMembersService.findMembers(id, req.user.id);
  }

  @Post(':id/members')
  @HttpCode(HttpStatus.CREATED)
  addMember(
    @Req() req: AuthRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: AddMemberDto,
  ) {
    return this.boardMembersService.addMember(id, req.user.id, dto);
  }

  @Patch(':id/members/:userId')
  updateMemberRole(
    @Req() req: AuthRequest,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) targetUserId: number,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.boardMembersService.updateMemberRole(
      id,
      targetUserId,
      req.user.id,
      dto,
    );
  }

  @Delete(':id/members/:userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  removeMember(
    @Req() req: AuthRequest,
    @Param('id', ParseIntPipe) id: number,
    @Param('userId', ParseIntPipe) targetUserId: number,
  ) {
    return this.boardMembersService.removeMember(id, targetUserId, req.user.id);
  }
}
