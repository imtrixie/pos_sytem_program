import { generateDocId } from '../lib/format';
import { LIMITS } from '../types';

export interface LocalAccount {
  id: string;
  companyName: string;
  username: string;
  passwordHash: string;
  salt: string;
  createdAt: number;
  lastLoginAt: number;
}

export interface LocalSessionUser {
  id: string;
  companyName: string;
  username: string;
  remembered: boolean;
}

const ACCOUNTS_KEY = 'trixie_pos_accounts_v1';
const SESSION_KEY = 'trixie_pos_session_v1';

interface StoredSession {
  accountId: string;
  remembered: boolean;
}

function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

function generateSalt(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(16);
    crypto.getRandomValues(bytes);
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
}

async function hashPassword(password: string, salt: string): Promise<string> {
  const input = `${salt}:${password}`;
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(input);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  }
  // Simple fallback for non-HTTPS environments without SubtleCrypto
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < input.length; i++) {
    const c = input.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

function readAccounts(): LocalAccount[] {
  try {
    const raw = window.localStorage.getItem(ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeAccounts(accounts: LocalAccount[]): void {
  window.localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

function saveSession(accountId: string, remembered: boolean): void {
  const payload = JSON.stringify({ accountId, remembered } satisfies StoredSession);
  if (remembered) {
    window.localStorage.setItem(SESSION_KEY, payload);
    window.sessionStorage.removeItem(SESSION_KEY);
  } else {
    window.sessionStorage.setItem(SESSION_KEY, payload);
    window.localStorage.removeItem(SESSION_KEY);
  }
}

function readStoredSession(): StoredSession | null {
  try {
    const localRaw = window.localStorage.getItem(SESSION_KEY);
    if (localRaw) return JSON.parse(localRaw) as StoredSession;
    const sessRaw = window.sessionStorage.getItem(SESSION_KEY);
    if (sessRaw) return JSON.parse(sessRaw) as StoredSession;
    return null;
  } catch {
    return null;
  }
}

export function listSavedAccounts(): Pick<LocalAccount, 'id' | 'companyName' | 'username' | 'lastLoginAt'>[] {
  return readAccounts()
    .map(({ id, companyName, username, lastLoginAt }) => ({
      id,
      companyName,
      username,
      lastLoginAt,
    }))
    .sort((a, b) => b.lastLoginAt - a.lastLoginAt);
}

export function restoreSession(): LocalSessionUser | null {
  const session = readStoredSession();
  if (!session?.accountId) return null;
  const account = readAccounts().find((a) => a.id === session.accountId);
  if (!account) {
    clearSession();
    return null;
  }
  return {
    id: account.id,
    companyName: account.companyName,
    username: account.username,
    remembered: session.remembered,
  };
}

export function clearSession(): void {
  window.localStorage.removeItem(SESSION_KEY);
  window.sessionStorage.removeItem(SESSION_KEY);
}

export async function registerLocalAccount(input: {
  companyName: string;
  username: string;
  password: string;
  rememberMe: boolean;
}): Promise<LocalSessionUser> {
  const companyName = input.companyName.trim().slice(0, LIMITS.STORE_NAME_MAX);
  const username = normalizeUsername(input.username);
  const password = input.password;

  if (!companyName) {
    throw new Error('Vui lòng nhập tên cửa hàng hoặc công ty.');
  }
  if (username.length < 3) {
    throw new Error('Tên đăng nhập cần tối thiểu 3 ký tự.');
  }
  if (/\s/.test(username)) {
    throw new Error('Tên đăng nhập không được chứa khoảng trắng.');
  }
  if (password.length < 4) {
    throw new Error('Mật khẩu cần tối thiểu 4 ký tự.');
  }

  const accounts = readAccounts();
  if (accounts.some((a) => a.username === username)) {
    throw new Error('Tên đăng nhập này đã tồn tại trên thiết bị.');
  }

  const now = Date.now();
  const salt = generateSalt();
  const passwordHash = await hashPassword(password, salt);
  const account: LocalAccount = {
    id: generateDocId('acc'),
    companyName,
    username,
    passwordHash,
    salt,
    createdAt: now,
    lastLoginAt: now,
  };

  writeAccounts([...accounts, account]);
  saveSession(account.id, input.rememberMe);

  return {
    id: account.id,
    companyName: account.companyName,
    username: account.username,
    remembered: input.rememberMe,
  };
}

export async function loginLocalAccount(input: {
  username: string;
  password: string;
  rememberMe: boolean;
}): Promise<LocalSessionUser> {
  const username = normalizeUsername(input.username);
  if (!username || !input.password) {
    throw new Error('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.');
  }

  const accounts = readAccounts();
  const idx = accounts.findIndex((a) => a.username === username);
  if (idx === -1) {
    throw new Error('Không tìm thấy tài khoản này trên thiết bị. Bạn hãy tạo tài khoản mới nhé.');
  }

  const account = accounts[idx];
  const candidateHash = await hashPassword(input.password, account.salt);
  if (candidateHash !== account.passwordHash) {
    throw new Error('Mật khẩu chưa chính xác.');
  }

  accounts[idx] = { ...account, lastLoginAt: Date.now() };
  writeAccounts(accounts);
  saveSession(account.id, input.rememberMe);

  return {
    id: account.id,
    companyName: account.companyName,
    username: account.username,
    remembered: input.rememberMe,
  };
}

export function deleteLocalAccount(accountId: string): void {
  const remaining = readAccounts().filter((a) => a.id !== accountId);
  writeAccounts(remaining);
  window.localStorage.removeItem(`trixie_pos_store_v1:${accountId}`);
  const session = readStoredSession();
  if (session?.accountId === accountId) {
    clearSession();
  }
}
