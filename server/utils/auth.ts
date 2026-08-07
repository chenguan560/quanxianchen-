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

// 生产环境禁止使用公开的硬编码回退密钥，否则任何人可伪造任意用户 token 绕过认证。
// 开发环境缺失时使用回退值并打印警告，便于本地快速启动。
const DEV_JWT_SECRET = 'hardwareforge-dev-secret-do-not-use-in-production';
const JWT_SECRET = process.env.JWT_SECRET || (() => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[auth] JWT_SECRET 必须在生产环境显式配置，拒绝启动（防止伪造 token）');
  }
  console.warn('[auth] WARNING: JWT_SECRET 未配置，使用开发用回退密钥，请勿用于生产环境');
  return DEV_JWT_SECRET;
})();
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
  /** 必须是已经过 hashPassword 的 bcrypt 哈希（如 $2a$/$2b$/$2y$ 开头），调用方不得传明文密码 */
  passwordHash?: string;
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

  if (data.passwordHash) {
    // 防御性校验：防止调用方误传明文密码直接落盘
    if (!/^\$2[aby]\$\d{2}\$/.test(data.passwordHash)) {
      throw new Error('[auth] createUser: passwordHash 必须是 bcrypt 哈希（$2a$/$2b$/$2y$ 开头），拒绝存储明文密码');
    }
    newUser.passwordHash = data.passwordHash;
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
