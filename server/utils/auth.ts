import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { AuthUser } from '../../shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const USERS_PATH = path.join(__dirname, '..', 'data', 'users.json');

// ===== 用户文件操作 =====

interface StoredUser {
  id: string;
  username: string;
  email: string;
  passwordHash?: string;
  githubId?: string;
  avatar?: string;
  createdAt: string;
}

function readUsers(): StoredUser[] {
  try {
    if (!fs.existsSync(USERS_PATH)) return [];
    const raw = fs.readFileSync(USERS_PATH, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

function writeUsers(users: StoredUser[]): void {
  const dir = path.dirname(USERS_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(USERS_PATH, JSON.stringify(users, null, 2), 'utf-8');
}

// ===== JWT =====

const JWT_SECRET = process.env.JWT_SECRET || 'hardwareforge-dev-secret-do-not-use-in-production';
const JWT_EXPIRES_IN = '7d';

export function signToken(userId: string, email: string): string {
  return jwt.sign({ userId, email }, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

export function verifyToken(token: string): { userId: string; email: string } | null {
  try {
    return jwt.verify(token, JWT_SECRET) as { userId: string; email: string };
  } catch {
    return null;
  }
}

// ===== 密码 =====

const SALT_ROUNDS = 10;

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

// ===== 用户 CRUD =====

export function findUserByEmail(email: string): StoredUser | undefined {
  return readUsers().find(u => u.email.toLowerCase() === email.toLowerCase());
}

export function findUserByGithubId(githubId: string): StoredUser | undefined {
  return readUsers().find(u => u.githubId === githubId);
}

export function findUserById(id: string): StoredUser | undefined {
  return readUsers().find(u => u.id === id);
}

export function createUser(data: {
  username: string;
  email: string;
  password?: string;
  githubId?: string;
  avatar?: string;
}): StoredUser {
  const users = readUsers();

  const newUser: StoredUser = {
    id: crypto.randomUUID(),
    username: data.username,
    email: data.email.toLowerCase(),
    createdAt: new Date().toISOString(),
  };

  if (data.password) {
    // 同步 bcrypt hash — 注册流程已 await，此处仅存储
    // 注意：createUser 被 register 调用时 password 已 hash 完成
    newUser.passwordHash = data.password;
  }
  if (data.githubId) newUser.githubId = data.githubId;
  if (data.avatar) newUser.avatar = data.avatar;

  users.push(newUser);
  writeUsers(users);
  return newUser;
}

export function toAuthUser(stored: StoredUser): AuthUser {
  return {
    id: stored.id,
    username: stored.username,
    email: stored.email,
    avatar: stored.avatar,
    createdAt: stored.createdAt,
  };
}
