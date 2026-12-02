import { describe, expect, it } from "vitest";
import express from "express";
import { IncomingMessage, ServerResponse } from "node:http";
import { Duplex } from "node:stream";
import {
  apiLimiter,
  createApiLimiter,
  createLoginLimiter,
  loginLimiter,
} from "./rateLimit.js";

class MockSocket extends Duplex {
  remoteAddress: string;
  chunks: Buffer[] = [];

  constructor(remoteAddress = "127.0.0.1") {
    super();
    this.remoteAddress = remoteAddress;
  }

  _read() {
    this.push(null);
  }

  _write(chunk: Buffer | string, _encoding: BufferEncoding, callback: (error?: Error | null) => void) {
    this.chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    callback();
  }
}

type DispatchOptions = {
  method?: string;
  url: string;
  body?: unknown;
  ip?: string;
};

type DispatchResponse = {
  status: number;
  headers: Record<string, string | string[] | number | undefined>;
  json: () => unknown;
  getHeader: (name: string) => string | undefined;
};

async function dispatch(app: express.Express, options: DispatchOptions): Promise<DispatchResponse> {
  const payload = options.body !== undefined ? Buffer.from(JSON.stringify(options.body)) : undefined;
  const socket = new MockSocket(options.ip ?? "127.0.0.1");

  const req = new IncomingMessage(socket as never);
  req.method = options.method ?? "GET";
  req.url = options.url;
  if (payload) {
    req.headers["content-type"] = "application/json";
    req.headers["content-length"] = String(payload.length);
    req.push(payload);
  }
  req.push(null);

  const res = new ServerResponse(req);
  const responseSocket = new MockSocket(options.ip ?? "127.0.0.1");
  res.assignSocket(responseSocket as never);

  return new Promise((resolve, reject) => {
    res.on("finish", () => {
      const raw = Buffer.concat(responseSocket.chunks).toString("utf8");
      const headerEnd = raw.indexOf("\r\n\r\n");
      const bodyText = headerEnd >= 0 ? raw.slice(headerEnd + 4) : "";
      const headers = res.getHeaders();

      resolve({
        status: res.statusCode,
        headers,
        json: () => JSON.parse(bodyText),
        getHeader: (name: string) => {
          const val = res.getHeader(name);
          if (val === undefined) return undefined;
          return Array.isArray(val) ? val.join(", ") : String(val);
        },
      });
    });

    app(req as never, res as never, (err?: unknown) => {
      if (err) reject(err);
    });
  });
}

describe("apiLimiter", () => {
  it("retorna 429 ao exceder o limite e inclui os headers padrão", async () => {
    const app = express();
    app.use("/api", createApiLimiter({ limit: 2 }));
    app.get("/api/tasks", (_req, res) => {
      res.json({ ok: true });
    });

    const r1 = await dispatch(app, { url: "/api/tasks" });
    const r2 = await dispatch(app, { url: "/api/tasks" });
    const r3 = await dispatch(app, { url: "/api/tasks" });

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.json()).toEqual({
      message: "Muitas requisições. Tente novamente em alguns minutos.",
    });
    expect(r3.getHeader("ratelimit")).toBeTruthy();
    expect(r3.getHeader("ratelimit-policy")).toBeTruthy();
    expect(r3.getHeader("retry-after")).toBeTruthy();
  });

  it("ignora POST /api/auth/login para não duplicar limite com loginLimiter", async () => {
    const app = express();
    app.use(express.json());
    app.use("/api", createApiLimiter({ limit: 1 }));
    app.get("/api/tasks", (_req, res) => res.json({ ok: true }));
    app.post("/api/auth/login", (_req, res) => res.status(401).json({ message: "Erro" }));

    expect((await dispatch(app, { url: "/api/tasks" })).status).toBe(200);
    expect((await dispatch(app, { url: "/api/tasks" })).status).toBe(429);

    const loginRes = await dispatch(app, {
      method: "POST",
      url: "/api/auth/login",
      body: { email: "a@b.com", password: "123" },
    });
    expect(loginRes.status).toBe(401);
    expect(loginRes.getHeader("ratelimit")).toBeUndefined();
  });

  it("exporta apiLimiter configurado com limite 300", async () => {
    const app = express();
    app.use("/api", apiLimiter);
    app.get("/api/tasks", (_req, res) => res.json({ ok: true }));

    const res = await dispatch(app, { url: "/api/tasks" });

    expect(res.status).toBe(200);
    expect(res.getHeader("ratelimit-policy")).toContain("300;");
  });
});

describe("loginLimiter", () => {
  function createLoginApp(limit = 2) {
    const app = express();
    app.use(express.json());
    app.post("/api/auth/login", createLoginLimiter({ limit }), (req, res) => {
      if (req.body?.password === "correta") {
        return res.status(200).json({ ok: true });
      }
      return res.status(401).json({ message: "Email ou senha incorretos." });
    });
    return app;
  }

  function postLogin(app: express.Express, email: string, password: string, ip = "127.0.0.1") {
    return dispatch(app, {
      method: "POST",
      url: "/api/auth/login",
      body: { email, password },
      ip,
    });
  }

  it("bloqueia após exceder falhas de login para o mesmo IP + email (normalizando email)", async () => {
    const app = createLoginApp(2);

    expect((await postLogin(app, "User@Test.com", "errada")).status).toBe(401);
    expect((await postLogin(app, " user@test.com ", "errada")).status).toBe(401);

    const blocked = await postLogin(app, "user@test.com", "errada");
    expect(blocked.status).toBe(429);
    expect(blocked.json()).toEqual({
      message: "Muitas tentativas de login. Tente novamente em 15 minutos.",
    });
  });

  it("não bloqueia outro email no mesmo IP", async () => {
    const app = createLoginApp(2);

    await postLogin(app, "a@test.com", "errada");
    await postLogin(app, "a@test.com", "errada");
    expect((await postLogin(app, "a@test.com", "errada")).status).toBe(429);

    const otherEmail = await postLogin(app, "b@test.com", "errada");
    expect(otherEmail.status).toBe(401);
  });

  it("não bloqueia o mesmo email vindo de IPs diferentes", async () => {
    const app = createLoginApp(2);

    await postLogin(app, "user@test.com", "errada", "10.0.0.1");
    await postLogin(app, "user@test.com", "errada", "10.0.0.1");
    expect((await postLogin(app, "user@test.com", "errada", "10.0.0.1")).status).toBe(429);

    const otherIp = await postLogin(app, "user@test.com", "errada", "10.0.0.2");
    expect(otherIp.status).toBe(401);
  });

  it("não contabiliza logins bem-sucedidos (skipSuccessfulRequests)", async () => {
    const app = createLoginApp(2);

    expect((await postLogin(app, "ok@test.com", "correta")).status).toBe(200);
    expect((await postLogin(app, "ok@test.com", "correta")).status).toBe(200);
    expect((await postLogin(app, "ok@test.com", "correta")).status).toBe(200);

    expect((await postLogin(app, "ok@test.com", "errada")).status).toBe(401);
    expect((await postLogin(app, "ok@test.com", "errada")).status).toBe(401);
    expect((await postLogin(app, "ok@test.com", "errada")).status).toBe(429);
  });

  it("exporta loginLimiter configurado com limite 10", async () => {
    const app = express();
    app.use(express.json());
    app.post("/api/auth/login", loginLimiter, (_req, res) => {
      res.status(401).json({ message: "Erro" });
    });

    const res = await postLogin(app, "check@test.com", "errada");

    expect(res.status).toBe(401);
    expect(res.getHeader("ratelimit-policy")).toContain("10;");
  });
});
