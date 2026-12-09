import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BoardRole, Priority } from '@/generated/prisma/client';

const GUEST_EMAIL_SUFFIX = '@guest.taskwatch.local';

/**
 * 訪客帳號的 Email 固定由前端產生為 guest-<uuid>@guest.taskwatch.local。
 * 透過 Email 網域判斷，不需要額外的資料庫欄位。
 */
export function isGuestEmail(email: string): boolean {
  return email.toLowerCase().endsWith(GUEST_EMAIL_SUFFIX);
}

function daysFromNow(days: number): Date {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
}

interface SampleTask {
  title: string;
  description: string;
  priority: Priority;
  dueInDays?: number;
}

interface SampleColumn {
  name: string;
  tasks: SampleTask[];
}

const SAMPLE_BOARD_NAME = '範例看板';

const SAMPLE_COLUMNS: SampleColumn[] = [
  {
    name: '待辦',
    tasks: [
      {
        title: '建立你的第一個任務',
        description: '點擊右上角的「新增任務」，建立一個屬於你的任務。',
        priority: Priority.HIGH,
        dueInDays: 2,
      },
      {
        title: '試試拖曳任務',
        description: '把這張卡片拖到「進行中」，看看看板如何運作。',
        priority: Priority.MEDIUM,
        dueInDays: 3,
      },
      {
        title: '用 AI 生成下一個看板',
        description:
          '回到 『我的看板』，點擊 AI 按鈕，輸入一句話就能生成看板。每位訪客每天有 5 次額度。',
        priority: Priority.LOW,
        dueInDays: 7,
      },
    ],
  },
  {
    name: '進行中',
    tasks: [
      {
        title: '編輯這張任務',
        description: '點擊任務卡片，修改標題、描述、優先級或到期日。',
        priority: Priority.MEDIUM,
        dueInDays: 4,
      },
    ],
  },
  {
    name: '已完成',
    tasks: [
      {
        title: '登入 TaskWatch',
        description: '你已經完成第一步，開始探索吧！',
        priority: Priority.LOW,
      },
      {
        title: '了解訪客模式',
        description: '訪客資料為臨時資料，需要長期保存請註冊正式帳號。',
        priority: Priority.LOW,
      },
    ],
  },
];

@Injectable()
export class GuestSeedService {
  private readonly logger = new Logger(GuestSeedService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * 訪客模式自動建立任務範例看板。
   * 失敗時只記錄 log，不讓訪客登入流程失敗。
   */
  async seed(userId: number): Promise<number | null> {
    try {
      const board = await this.prisma.board.create({
        data: {
          name: SAMPLE_BOARD_NAME,
          ownerId: userId,
          boardMembers: {
            create: { userId, role: BoardRole.ADMIN },
          },
          columns: {
            create: SAMPLE_COLUMNS.map((column, columnIndex) => ({
              name: column.name,
              position: columnIndex,
              tasks: {
                create: column.tasks.map((task, taskIndex) => ({
                  title: task.title,
                  description: task.description,
                  priority: task.priority,
                  ...(task.dueInDays !== undefined
                    ? { dueDate: daysFromNow(task.dueInDays) }
                    : {}),
                  position: taskIndex,
                  createdBy: userId,
                })),
              },
            })),
          },
        },
        select: { id: true },
      });

      this.logger.log(`已為訪客 ${userId} 建立範例看板 ${board.id}`);
      return board.id;
    } catch (error) {
      this.logger.error(
        `訪客 ${userId} 的範例看板建立失敗`,
        error instanceof Error ? error.stack : String(error),
      );
      return null;
    }
  }
}
