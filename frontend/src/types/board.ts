import type { User } from './auth';

// --- Shared ---
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
export type BoardRole = 'ADMIN' | 'MEMBER' | 'GUEST';

// --- Board ---
export interface Board {
  id: number;
  name: string;
  ownerId: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  columns: Column[];
  boardMembers: BoardMember[];
}

export interface BoardListItem {
  id: number;
  name: string;
  ownerId: number;
  archivedAt: string | null;
  createdAt: string;
  updatedAt: string;
  currentUserRole?: BoardRole | null;
  _count: {
    columns: number;
    boardMembers: number;
  };
}

export interface BoardSearchResult {
  id: number;
  name: string;
  updatedAt: string;
}

export interface CreateBoardRequest {
  name: string;
}

export interface UpdateBoardRequest {
  name?: string;
}

// --- Board Member ---
export interface BoardMember {
  id: number;
  boardId: number;
  userId: number;
  role: BoardRole;
  joinedAt: string;
  user: User;
}

export interface UserSearchResult {
  id: number;
  name: string;
  email: string;
}

export interface AddMemberRequest {
  query: string;
  role?: BoardRole;
}

export interface UpdateMemberRoleRequest {
  role: BoardRole;
}

// --- Column ---
export interface Column {
  id: number;
  boardId: number;
  name: string;
  position: number;
  createdAt: string;
  tasks: Task[];
}

export interface CreateColumnRequest {
  name: string;
  position?: number;
}

export interface UpdateColumnRequest {
  name?: string;
  position?: number;
}

export interface ReorderColumnsRequest {
  columns: { id: number; position: number }[];
}

// --- Task ---
export interface Task {
  id: number;
  columnId: number;
  title: string;
  description: string | null;
  priority: Priority;
  dueDate: string | null;
  position: number;
  createdBy: number;
  createdAt: string;
  updatedAt: string;
}

export interface CreateTaskRequest {
  title: string;
  description?: string;
  priority?: Priority;
  dueDate?: string;
  position?: number;
}

export interface UpdateTaskRequest {
  title?: string;
  description?: string | null;
  priority?: Priority;
  dueDate?: string | null;
  position?: number;
}

export interface MoveTaskRequest {
  targetColumnId?: number;
  position: number;
}
