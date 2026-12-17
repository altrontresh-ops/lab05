import '@/styles/main.scss';
import { fetchPostDetailsParallel, fetchPosts, request, runBenchmark } from '@/js/api.ts';
import type { Author, Post } from '@/js/types.ts';
import { Repository } from '@/js/types.ts';
import { debounce, storage } from '@/js/utils.ts';

const CACHE_KEY = 'posts_cache_lab6';
const CACHE_TTL = 5 * 60 * 1000;
const LIMIT = 6;

type UIMode = 'loading' | 'error' | 'empty' | 'success';

interface CachedPosts {
  timestamp: number;
  posts: Post[];
}

// Узагальнені сховища для двох сутностей (вимога Варіанта №1)
const postRepo = new Repository<Post>();
const authorRepo = new Repository<Author>();

let page = 1;
let query = '';
let controller: AbortController | null = null;

function getElement<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Елемент #${id} не знайдено у DOM`);
  return el as T;
}

const envInfo = document.getElementById('env-info');
const searchInput = getElement<HTMLInputElement>('search-input');
const loadMoreBtn = getElement<HTMLButtonElement>('load-more-btn');
const retryBtn = getElement<HTMLButtonElement>('retry-btn');
const test404Btn = getElement<HTMLButtonElement>('test-404-btn');
const benchmarkBtn = getElement<HTMLButtonElement>('benchmark-btn');
const corsBtn = getElement<HTMLButtonElement>('cors-test-btn');

const loadingBox = getElement<HTMLElement>('state-loading');
const errorBox = getElement<HTMLElement>('state-error');
const errorText = getElement<HTMLElement>('error-message');
const emptyBox = getElement<HTMLElement>('state-empty');
const postsGrid = getElement<HTMLElement>('posts-grid');
const cacheBadge = getElement<HTMLElement>('cache-status');
const detailsPanel = getElement<HTMLElement>('details-panel');
const benchmarkOutput = getElement<HTMLElement>('benchmark-output');

if (envInfo) {
  envInfo.textContent = `Режим: ${import.meta.env.VITE_APP_MODE || import.meta.env.MODE} (TypeScript)`;
}

function setUIState(mode: UIMode, message = ''): void {
  loadingBox.hidden = mode !== 'loading';
  errorBox.hidden = mode !== 'error';
  emptyBox.hidden = mode !== 'empty';
  postsGrid.hidden = mode !== 'success';
  searchInput.disabled = mode === 'loading';
  loadMoreBtn.disabled = mode === 'loading';
  if (message) errorText.textContent = message;
}

function renderPosts(posts: readonly Post[]): void {
  postsGrid.innerHTML = posts
    .map(
      (post) => `
      <article class="post-card" data-id="${post.id}">
        <h2 class="post-card__title">${post.title}</h2>
        <p class="post-card__body">${post.body}</p>
        <button type="button" class="post-card__btn post-card__btn--accent" data-details-id="${post.id}">
          Деталі (Promise.all)
        </button>
      </article>
    `,
    )
    .join('');
}

async function loadPosts(append = false): Promise<void> {
  if (controller) controller.abort();
  controller = new AbortController();

  if (!append) {
    setUIState('loading');
  }

  try {
    const newPosts = await fetchPosts(page, LIMIT, query, controller.signal);

    if (!append) {
      for (const existing of postRepo.list()) {
        postRepo.remove(existing.id);
      }
    }

    for (const post of newPosts) {
      postRepo.add(post);
    }

    const allPosts = postRepo.list();
    if (allPosts.length === 0) {
      setUIState('empty');
      return;
    }

    storage.save<CachedPosts>(CACHE_KEY, { timestamp: Date.now(), posts: [...allPosts] });
    cacheBadge.textContent = 'Дані з мережі (оновлено)';
    renderPosts(allPosts);
    setUIState('success');
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') return;
    const msg = err instanceof Error ? err.message : 'Невідома помилка';
    setUIState('error', msg);
  }
}

postsGrid.addEventListener('click', async (event: MouseEvent) => {
  const target = event.target as HTMLElement | null;
  const btn = target?.closest<HTMLButtonElement>('[data-details-id]');
  if (!btn) return;

  const postId = Number(btn.dataset.detailsId);
  if (Number.isNaN(postId)) return;

  detailsPanel.hidden = false;
  detailsPanel.innerHTML = '<p>Завантаження деталей...</p>';

  try {
    const { author, comments } = await fetchPostDetailsParallel(postId);
    authorRepo.add(author);
    const savedAuthor = authorRepo.get(author.id);

    detailsPanel.innerHTML = `
      <h3>Автор: ${savedAuthor?.name ?? author.name} (${author.email})</h3>
      <p>Коментарів: ${comments.length}</p>
      <ul>${comments
        .slice(0, 3)
        .map((c) => `<li><strong>${c.name}:</strong> ${c.body}</li>`)
        .join('')}</ul>
    `;
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Не вдалося завантажити деталі';
    detailsPanel.innerHTML = `<p class="error">${msg}</p>`;
  }
});

const handleSearch = debounce((value: string) => {
  query = value;
  page = 1;
  void loadPosts(false);
}, 350);

searchInput.addEventListener('input', (event: Event) => {
  const input = event.currentTarget as HTMLInputElement;
  handleSearch(input.value);
});

loadMoreBtn.addEventListener('click', () => {
  page += 1;
  void loadPosts(true);
});

retryBtn.addEventListener('click', () => {
  void loadPosts(false);
});

test404Btn.addEventListener('click', async () => {
  try {
    await request('https://jsonplaceholder.typicode.com/posts/999999');
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Помилка 404';
    setUIState('error', msg);
  }
});

benchmarkBtn.addEventListener('click', async () => {
  benchmarkOutput.hidden = false;
  benchmarkOutput.textContent = 'Виконання тесту...';
  try {
    const { sequentialMs, parallelMs } = await runBenchmark();
    benchmarkOutput.textContent = `Послідовно: ${sequentialMs} мс | Паралельно (Promise.all): ${parallelMs} мс`;
  } catch (err) {
    benchmarkOutput.textContent = err instanceof Error ? err.message : 'Помилка тесту';
  }
});

corsBtn.addEventListener('click', async () => {
  benchmarkOutput.hidden = false;
  benchmarkOutput.textContent = 'Перевірка CORS...';
  try {
    await request('https://jsonplaceholder.typicode.com/posts/1');
    benchmarkOutput.textContent = 'CORS запит успішний (HTTP 200)';
  } catch (err) {
    benchmarkOutput.textContent = err instanceof Error ? err.message : 'Помилка CORS';
  }
});

// Стартове завантаження з перевіркою кешу
const cached = storage.load<CachedPosts | null>(CACHE_KEY, null);
if (cached && Date.now() - cached.timestamp < CACHE_TTL && cached.posts.length > 0) {
  for (const post of cached.posts) postRepo.add(post);
  cacheBadge.textContent = 'Дані з кешу (localStorage)';
  renderPosts(postRepo.list());
  setUIState('success');
} else {
  void loadPosts(false);
}
