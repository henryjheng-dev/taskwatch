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

interface SampleBoard {
  name: string;
  columns: SampleColumn[];
}

const SAMPLE_BOARDS: SampleBoard[] = [
  {
    name: '美式炸雞製作流程專案',
    columns: [
      {
        name: '企劃與資料收集',
        tasks: [
          {
            title: '搜尋美式炸雞經典食譜',
            description: '研究裹粉配方與醃製比例',
            priority: Priority.HIGH,
          },
          {
            title: '確認設備需求',
            description: '確認油炸鍋與溫度計狀態',
            priority: Priority.MEDIUM,
          },
        ],
      },
      {
        name: '採購與準備',
        tasks: [
          {
            title: '採購新鮮雞肉與香料',
            description: '選購雞腿肉與所需的乾料與調味粉',
            priority: Priority.HIGH,
          },
          {
            title: '清理與準備廚房區域',
            description: '確保衛生環境與備料區規劃',
            priority: Priority.LOW,
          },
        ],
      },
      {
        name: '備料與醃製',
        tasks: [
          {
            title: '雞肉清潔與裁切',
            description: '處理雞肉表面的水分並裁切至適當大小',
            priority: Priority.HIGH,
          },
          {
            title: '調製醃料並進行醃製',
            description: '讓雞肉吸收香料風味，至少靜置兩小時',
            priority: Priority.HIGH,
          },
        ],
      },
      {
        name: '裹粉與油炸',
        tasks: [
          {
            title: '準備炸雞裹粉與酥脆層',
            description: '調配乾濕粉料以製作鱗片感',
            priority: Priority.MEDIUM,
          },
          {
            title: '油炸作業',
            description: '控制油溫並分批油炸至金黃酥脆',
            priority: Priority.HIGH,
          },
        ],
      },
      {
        name: '成品驗收',
        tasks: [
          {
            title: '品質測試',
            description: '檢查內部熟度與口感酥脆度',
            priority: Priority.MEDIUM,
          },
          {
            title: '成品擺盤與總結',
            description: '完成成品展示並記錄優化建議',
            priority: Priority.LOW,
          },
        ],
      },
    ],
  },
  {
    name: '美式熱狗堡五天製作專案',
    columns: [
      {
        name: '待辦',
        tasks: [
          {
            title: '食材採購與挑選',
            description: '採購新鮮熱狗、麵包、酸黃瓜與醬料',
            priority: Priority.HIGH,
            dueInDays: 1,
          },
          {
            title: '設備清潔與消毒',
            description: '準備煎台、加熱器與餐具的清潔工作',
            priority: Priority.MEDIUM,
            dueInDays: 1,
          },
          {
            title: '醬料調配測試',
            description: '調製經典黃芥末與番茄醬比例',
            priority: Priority.MEDIUM,
            dueInDays: 2,
          },
        ],
      },
      {
        name: '進行中',
        tasks: [
          {
            title: '熱狗烹調與保溫',
            description: '使用水煮或煎香方式處理熱狗並保持最佳溫度',
            priority: Priority.HIGH,
            dueInDays: 3,
          },
          {
            title: '麵包烘烤與組裝',
            description: '將熱狗堡麵包烤至外酥內軟並夾入熱狗',
            priority: Priority.HIGH,
            dueInDays: 4,
          },
        ],
      },
      {
        name: '完成',
        tasks: [
          {
            title: '成品品質確認與上菜',
            description: '撒上酸黃瓜碎與洋蔥，確認成品完美後出餐',
            priority: Priority.HIGH,
            dueInDays: 5,
          },
        ],
      },
      {
        name: '測試',
        tasks: [
          {
            title: '品嚐時間',
            description: '試菜',
            priority: Priority.MEDIUM,
            dueInDays: 14,
          },
        ],
      },
    ],
  },
  {
    name: '範例看板',
    columns: [
      {
        name: '待辦',
        tasks: [
          {
            title: '建立你的第一個任務',
            description: '點擊右上角的「建立看板」，建立一個屬於你的任務看板。',
            priority: Priority.HIGH,
            dueInDays: 2,
          },
          {
            title: '試試拖曳任務',
            description: '把這張卡片拖到「進行中」，看看看板如何運作。',
            priority: Priority.MEDIUM,
            dueInDays: 3,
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
            title: '用 AI 生成下一個看板',
            description:
              '回到 『我的看板』，點擊『AI 生成 』按鈕，輸入一句話就能生成看板。每位訪客每天有 5 次額度。',
            priority: Priority.LOW,
            dueInDays: 7,
          },
        ],
      },
    ],
  },
];

function boardCreateData(userId: number, board: SampleBoard) {
  return {
    name: board.name,
    ownerId: userId,
    boardMembers: {
      create: { userId, role: BoardRole.ADMIN },
    },
    columns: {
      create: board.columns.map((column, columnIndex) => ({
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
  };
}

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
      const boards = await this.prisma.$transaction(
        SAMPLE_BOARDS.map((board) =>
          this.prisma.board.create({
            data: boardCreateData(userId, board),
            select: { id: true },
          }),
        ),
      );

      this.logger.log(`已為訪客 ${userId} 建立 ${boards.length} 個範例看板`);
      return boards[0]?.id ?? null;
    } catch (error) {
      this.logger.error(
        `訪客 ${userId} 的範例看板建立失敗`,
        error instanceof Error ? error.stack : String(error),
      );
      return null;
    }
  }
}
