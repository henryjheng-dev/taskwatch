import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { AiService } from './ai.service';
import { GenerateBoardDto } from './dto/generate-board.dto';
import type { AuthRequest } from '../auth/interface';

@Controller('ai')
@UseGuards(JwtAuthGuard)
export class AiController {
  constructor(private readonly aiService: AiService) {}

  @Post('generate')
  @HttpCode(HttpStatus.CREATED)
  generateBoard(@Body() dto: GenerateBoardDto, @Req() req: AuthRequest) {
    return this.aiService.generateBoard(dto, req.user.id);
  }

  @Get('usage')
  getUsage(@Req() req: AuthRequest) {
    return this.aiService.getUsage(req.user.id);
  }
}
