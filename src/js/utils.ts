export function debounce<Args extends unknown[]>(
  fn: (...args: Args) => void,
  delay = 350,
): (...args: Args) => void {
  let timerId: ReturnType<typeof setTimeout> | undefined;
  return (...args: Args) => {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
    timerId = setTimeout(() => fn(...args), delay);
  };
}

export const storage = {
  load<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  save<T>(key: string, value: T): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Ігноруємо помилку квоти сховища
    }
  },
};
