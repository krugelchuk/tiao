export async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...options.headers },
  });
  const data = await response
    .json()
    .catch(() => ({ error: "Сервер недоступен. Проверьте запуск API." }));
  if (!response.ok)
    throw new Error(data.error || "Не удалось выполнить запрос");
  return data as T;
}
