import rateLimit, { ipKeyGenerator } from "express-rate-limit";

const QUINZE_MINUTOS = 15 * 60 * 1000;

type LimiterOverrides = {
  windowMs?: number;
  limit?: number;
};

export function createApiLimiter(overrides: LimiterOverrides = {}) {
  return rateLimit({
    windowMs: overrides.windowMs ?? QUINZE_MINUTOS,
    limit: overrides.limit ?? 300,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    skip: (req) => {
      const requestPath = `${req.baseUrl}${req.path}`.replace(/\/$/, "");
      return req.method === "POST" && requestPath === "/api/auth/login";
    },
    message: { message: "Muitas requisições. Tente novamente em alguns minutos." },
  });
}

export function createLoginLimiter(overrides: LimiterOverrides = {}) {
  return rateLimit({
    windowMs: overrides.windowMs ?? QUINZE_MINUTOS,
    limit: overrides.limit ?? 10,
    skipSuccessfulRequests: true,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    keyGenerator: (req) => {
      const ip = ipKeyGenerator(req.ip ?? "");
      const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
      return `${ip}:${email}`;
    },
    message: { message: "Muitas tentativas de login. Tente novamente em 15 minutos." },
  });
}

// Limite geral: vale para todas as rotas de /api (exceto login, que tem limitador próprio)
export const apiLimiter = createApiLimiter();

// Limite do login: bem mais curto, por IP + email, para dificultar adivinhar senhas
export const loginLimiter = createLoginLimiter();