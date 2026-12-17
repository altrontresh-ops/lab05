export interface Post {
  readonly id: number;
  readonly userId: number;
  title: string;
  body: string;
  createdAt?: string;
}

export interface Author {
  readonly id: number;
  name: string;
  username: string;
  email: string;
  website?: string;
}

export interface Comment {
  readonly id: number;
  readonly postId: number;
  name: string;
  email: string;
  body: string;
}

// Дискриміноване об'єднання станів інтерфейсу
export type AppState =
  | { status: 'idle' }
  | { status: 'loading' }
  | { status: 'ready'; posts: Post[] }
  | { status: 'error'; message: string };

// Узагальнений результат операції
export type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };

// Утилітарні типи (Варіант 1: Omit, Partial, Pick)
export type PostDraft = Omit<Post, 'id'>;
export type PostPatch = Partial<PostDraft>;
export type PostCard = Pick<Post, 'id' | 'title' | 'userId'>;
export type AuthorDraft = Omit<Author, 'id'>;
export type AuthorPatch = Partial<AuthorDraft>;

// Узагальнене сховище (Варіант 1)
export interface Identifiable {
  readonly id: number;
}

export class Repository<T extends Identifiable> {
  private items = new Map<number, T>();

  add(item: T): void {
    this.items.set(item.id, item);
  }

  get(id: number): T | undefined {
    return this.items.get(id);
  }

  update(id: number, patch: Partial<Omit<T, 'id'>>): T | undefined {
    const current = this.items.get(id);
    if (!current) return undefined;
    const next = { ...current, ...patch } as T;
    this.items.set(id, next);
    return next;
  }

  remove(id: number): boolean {
    return this.items.delete(id);
  }

  list(): readonly T[] {
    return [...this.items.values()];
  }
}
