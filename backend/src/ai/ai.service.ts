import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Priority } from '@/generated/prisma/client';
import { GoogleGenAI, Type } from '@google/genai';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { GenerateBoardDto } from './dto/generate-board.dto';

/** Redis Key 格式：ai_usage:{userId} */
const aiUsageKey = (userId: number) => `ai_usage:${userId}`;
/** TTL = 24 小時 */
const SECONDS_IN_A_DAY = 24 * 60 * 60;

/** AI 生成日期的時區基準 */
const APP_TIME_ZONE = 'Asia/Taipei';

/**
 * Gemini 預期回傳的 JSON 結構（型別定義）
 * 對應 PRD §7.2 回應格式規格
 */
interface GeminiColumn {
  name: string;
  tasks: {
    title: string;
    description?: string;
    priority: 'low' | 'medium' | 'high';
    dueDate?: string | null;
  }[];
}

interface GeminiBoardSchema {
  boardName: string;
  columns: GeminiColumn[];
}

/**
 * 對應 GeminiBoardSchema 的 JSON Schema。
 * 交給 generateContent 的 responseSchema，讓 Gemini 強制輸出符合此結構的 JSON。
 */
const boardResponseSchema = {
  type: Type.OBJECT,
  properties: {
    boardName: {
      type: Type.STRING,
      description: '看板名稱',
    },
    columns: {
      type: Type.ARRAY,
      description:
        '最多 5 個欄位，欄位名稱應反映工作流程狀態（例如：待辦、進行中、完成）',
      items: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING, description: '欄位名稱' },
          tasks: {
            type: Type.ARRAY,
            description: '每個欄位最多 5 個任務',
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING, description: '任務標題' },
                description: {
                  type: Type.STRING,
                  description: '任務描述（可選）',
                  nullable: true,
                },
                priority: {
                  type: Type.STRING,
                  enum: ['low', 'medium', 'high'],
                  description: '任務優先級',
                },
                dueDate: {
                  type: Type.STRING,
                  description: '截止日期（YYYY-MM-DD 格式，可選）',
                  nullable: true,
                },
              },
              required: ['title', 'priority'],
            },
          },
        },
        required: ['name', 'tasks'],
      },
    },
  },
  required: ['boardName', 'columns'],
};

/**
 * 防止格式錯誤或不存在的日期（例如 AI 誤生成的無效日期）污染後續流程；
 * 僅接受合法的 UTC `YYYY-MM-DD` 日期，否則回傳 null。
 */
export function toUtcDateOnly(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));

  const valid =
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day;

  return valid ? date : null;
}

export function todayDateString(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Task 截止日：
 * - 未提供日期時回傳 null，不自動補成今天，保留讓使用者自行決定的空間
 * - 如果任務時間為無效日期或是小於當下日期，則一律改為今天
 */
export function resolveDueDate(
  value: string | null | undefined,
  today: string,
): Date | null {
  if (!value) return null;

  const todayDate = toUtcDateOnly(today);
  if (!todayDate) {
    throw new Error(`Invalid today date: ${today}`);
  }

  const parsed = toUtcDateOnly(value);
  if (!parsed || parsed.getTime() < todayDate.getTime()) {
    return todayDate;
  }
  return parsed;
}

@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly genai: GoogleGenAI;
  private readonly aiDailyLimit: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly configService: ConfigService,
  ) {
    const apiKey = this.configService.getOrThrow<string>('GEMINI_API_KEY');
    this.genai = new GoogleGenAI({ apiKey });
    this.aiDailyLimit = this.configService.get<number>('AI_DAILY_LIMIT') ?? 5;
  }

  /**
   * POST /ai/generate
   * 根據使用者描述，用 Gemini 生成看板結構，並批次寫入 DB。
   * 每日限額（Redis 計數）。
   */
  async generateBoard(dto: GenerateBoardDto, userId: number) {
    // ── 1. 先 INCR，再 check（原子操作，無 race condition）──────
    const usageKey = aiUsageKey(userId);
    const count = await this.redis.increment(usageKey, SECONDS_IN_A_DAY);
    if (count > this.aiDailyLimit) {
      // 超限請求不應消耗額度：把剛才 INCR 的計數退還，避免 used 持續膨脹
      await this.redis.decrement(usageKey);
      const ttl = await this.redis.ttl(usageKey);
      throw new HttpException(
        `今日 AI 生成次數已達上限（${this.aiDailyLimit} 次），${Math.ceil(ttl / 3600)} 小時後重置`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 涵蓋 Gemini 失敗與 DB 交易失敗兩種情境，避免使用者因系統錯誤而扣掉次數
    try {
      const today = todayDateString();
      const parsedBoard = await this.callGemini(dto.prompt, today);
      return await this.persistBoard(parsedBoard, userId, today);
    } catch (error) {
      this.logger.error('AI 生成失敗', error);
      await this.redis.decrement(usageKey);
      throw new BadRequestException('AI 生成失敗，請重新嘗試或修改描述');
    }
  }

  /**
   * 呼叫 Gemini 回傳解析後的看板結構。
   */
  private async callGemini(
    prompt: string,
    today: string,
  ): Promise<GeminiBoardSchema> {
    const systemPrompt = `你是一位業界資深專業的 PM，客戶會描述一個專案需求，你需要依照他的需求依照你的專業為其生成詳細的看板結構。
規則：
- 最多 5 個欄位
- 每個欄位最多 5 個任務
- 使用繁體中文回應（若使用者用英文輸入則用英文）
- 欄位名稱應反映工作流程狀態（例如：待辦、進行中、完成）
- 今天是 ${today}（Asia/Taipei）
- 若使用者要求安排時程（例如「一週內每天」）但沒有指定起始日，請以今天為起點，將任務分散到不同日期，不要全部排在同一天
- 若使用者明確指定日期，直接使用該日期
- 若使用者沒有提到任何日期，dueDate 必須為 null，不要自行推測或發明日期`;

    const response = await this.genai.models.generateContent({
      model: 'gemini-3.1-flash-lite',
      contents: prompt,
      config: {
        systemInstruction: systemPrompt,
        responseMimeType: 'application/json',
        responseSchema: boardResponseSchema,
        temperature: 1,
        maxOutputTokens: 65536,
        topP: 0.95,
      },
    });

    const raw = response.text;
    if (!raw) {
      throw new Error('Gemini 回傳內容為空');
    }
    // responseSchema 已保證輸出是符合結構的 JSON，不需要再處理 markdown code fence
    return JSON.parse(raw) as GeminiBoardSchema;
  }

  /**
   * Prisma Transaction：批次建立 Board + Columns + Tasks。
   * 任一 INSERT 失敗會整筆回滾。
   */
  private async persistBoard(
    parsedBoard: GeminiBoardSchema,
    userId: number,
    today: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const createdBoard = await tx.board.create({
        data: {
          name: parsedBoard.boardName,
          ownerId: userId,
          boardMembers: {
            create: { userId, role: 'ADMIN' },
          },
        },
      });

      for (
        let colIndex = 0;
        colIndex < parsedBoard.columns.length;
        colIndex++
      ) {
        const col = parsedBoard.columns[colIndex];
        const createdCol = await tx.column.create({
          data: {
            name: col.name,
            position: colIndex,
            boardId: createdBoard.id,
          },
        });

        if (col.tasks && col.tasks.length > 0) {
          await tx.task.createMany({
            data: col.tasks.map((task, taskIndex) => ({
              title: task.title,
              description: task.description ?? null,
              priority: task.priority.toUpperCase() as Priority,
              dueDate: resolveDueDate(task.dueDate, today),
              position: taskIndex,
              columnId: createdCol.id,
              createdBy: userId,
            })),
          });
        }
      }

      // 回傳完整的 board 含 columns + tasks
      return tx.board.findUniqueOrThrow({
        where: { id: createdBoard.id },
        include: {
          columns: {
            orderBy: { position: 'asc' },
            include: {
              tasks: { orderBy: { position: 'asc' } },
            },
          },
        },
      });
    });
  }

  /**
   * GET /ai/usage
   * 查詢今日已使用次數及剩餘次數。
   */
  async getUsage(userId: number) {
    const usageKey = aiUsageKey(userId);
    const used = await this.redis.get(usageKey);
    const ttl = await this.redis.ttl(usageKey);

    return {
      used,
      remaining: Math.max(0, this.aiDailyLimit - used),
      limit: this.aiDailyLimit,
      resetsIn: ttl > 0 ? ttl : 0,
    };
  }
}
