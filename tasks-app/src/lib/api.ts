const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:3000";

export class ApiError extends Error {
  status: number;
  data: unknown;

  constructor(status: number, message: string, data: unknown) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export type User = {
  id: number;
  name: string;
  email: string;
  role: "EDITOR" | "LEITOR";
};

export function getUser(): User | null {
  try {
    const raw = localStorage.getItem("user");
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

export function setUser(user: User) {
  try {
    localStorage.setItem("user", JSON.stringify(user));
  } catch {
    // sem armazenamento disponível
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem("token");
  } catch {
    return null;
  }
}

export function setToken(token: string) {
  try {
    localStorage.setItem("token", token);
  } catch {
    // sem armazenamento disponível: o usuário terá de logar de novo
  }
}

export function clearToken() {
  try {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
  } catch {
    // nada a fazer
  }
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();

  const res = await fetch(`${API_URL}/api${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });

  if (res.status === 204) return undefined as T;

  const data = await res.json().catch(() => null);

  if (!res.ok) {
    throw new ApiError(res.status, data?.message ?? "Erro inesperado.", data);
  }

  return data as T;
}