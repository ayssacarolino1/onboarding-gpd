import rateLimit from "express-rate-limit";

const QUINZE_MINUTOS = 15 * 60 * 1000;

// Limite geral: vale para todas as rotas de /api
export const apiLimiter = rateLimit({
  windowMs: QUINZE_MINUTOS,
  limit: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Muitas requisições. Tente novamente em alguns minutos." },
});

// Limite do login: bem mais curto, para dificultar adivinhar senhas
export const loginLimiter = rateLimit({
  windowMs: QUINZE_MINUTOS,
  limit: 10,
  skipSuccessfulRequests: true,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { message: "Muitas tentativas de login. Tente novamente em 15 minutos." },
});