import type { Author, Comment, Post } from './types.ts';

const BASE_URL: string = import.meta.env.VITE_API_URL || 'https://jsonplaceholder.typicode.com';

export class HttpError extends Error {
  public readonly status: number;

  constructor(status: number, statusText: string) {
    super(`HTTP ${status}: ${statusText || 'Помилка запиту'}`);
    this.name = 'HttpError';
    this.status = status;
  }
}

export interface RequestOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  signal?: AbortSignal | null;
}

// Захисники типів (Type Guards) для перевірки даних з REST API
export function isPost(value: unknown): value is Post {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof (value as { id: unknown }).id === 'number' &&
    'userId' in value &&
    typeof (value as { userId: unknown }).userId === 'number' &&
    'title' in value &&
    typeof (value as { title: unknown }).title === 'string' &&
    'body' in value &&
    typeof (value as { body: unknown }).body === 'string'
  );
}

export function isPostArray(value: unknown): value is Post[] {
  return Array.isArray(value) && value.every(isPost);
}

export function isAuthor(value: unknown): value is Author {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof (value as { id: unknown }).id === 'number' &&
    'name' in value &&
    typeof (value as { name: unknown }).name === 'string' &&
    'email' in value &&
    typeof (value as { email: unknown }).email === 'string'
  );
}

export function isComment(value: unknown): value is Comment {
  return (
    typeof value === 'object' &&
    value !== null &&
    'id' in value &&
    typeof (value as { id: unknown }).id === 'number' &&
    'postId' in value &&
    typeof (value as { postId: unknown }).postId === 'number' &&
    'body' in value &&
    typeof (value as { body: unknown }).body === 'string'
  );
}

export function isCommentArray(value: unknown): value is Comment[] {
  return Array.isArray(value) && value.every(isComment);
}

export async function request(url: string, options: RequestOptions = {}): Promise<unknown> {
  const { method = 'GET', body = null, headers = {}, signal = null } = options;
  const fetchHeaders: Record<string, string> = {
    Accept: 'application/json',
    ...headers,
  };

  const fetchOptions: RequestInit = { method, headers: fetchHeaders };

  if (body !== null) {
    fetchHeaders['Content-Type'] = 'application/json';
    fetchOptions.body = JSON.stringify(body);
  }

  const timeoutSignal = AbortSignal.timeout(5000);
  fetchOptions.signal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  const response = await fetch(url, fetchOptions);
  if (!response.ok) {
    throw new HttpError(response.status, response.statusText);
  }

  try {
    return (await response.json()) as unknown;
  } catch {
    throw new Error('Некоректний формат JSON');
  }
}

export async function requestWithRetry(
  url: string,
  options: RequestOptions = {},
  retries = 2,
): Promise<unknown> {
  try {
    return await request(url, options);
  } catch (error) {
    if (retries <= 0 || (error instanceof Error && error.name === 'AbortError')) {
      throw error;
    }
    return requestWithRetry(url, options, retries - 1);
  }
}

export async function fetchPosts(
  page = 1,
  limit = 6,
  query = '',
  signal: AbortSignal | null = null,
): Promise<Post[]> {
  const params = new URLSearchParams({ _page: String(page), _limit: String(limit) });
  if (query.trim()) params.set('q', query.trim());

  const data = await requestWithRetry(`${BASE_URL}/posts?${params.toString()}`, { signal });
  if (!isPostArray(data)) {
    throw new Error('Отримано некоректну структуру списку публікацій');
  }
  return data;
}

export async function fetchPostDetailsParallel(
  postId: number,
  signal: AbortSignal | null = null,
): Promise<{ author: Author; comments: Comment[] }> {
  const [authorRaw, commentsRaw] = await Promise.all([
    request(`${BASE_URL}/users/${postId}`, { signal }),
    request(`${BASE_URL}/posts/${postId}/comments`, { signal }),
  ]);

  if (!isAuthor(authorRaw)) {
    throw new Error('Некоректний формат даних автора');
  }
  if (!isCommentArray(commentsRaw)) {
    throw new Error('Некоректний формат коментарів');
  }

  return { author: authorRaw, comments: commentsRaw };
}

export async function runBenchmark(): Promise<{ sequentialMs: number; parallelMs: number }> {
  const t1 = performance.now();
  await request(`${BASE_URL}/posts/1`);
  await request(`${BASE_URL}/users/1`);
  const sequentialMs = Math.round(performance.now() - t1);

  const t2 = performance.now();
  await Promise.all([request(`${BASE_URL}/posts/1`), request(`${BASE_URL}/users/1`)]);
  const parallelMs = Math.round(performance.now() - t2);

  return { sequentialMs, parallelMs };
}
