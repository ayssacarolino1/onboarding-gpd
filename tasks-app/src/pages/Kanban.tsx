import { useEffect, useState } from "react";
import type { DragEvent, FormEvent } from "react";
import toast from "react-hot-toast";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError, clearToken, getUser } from "../lib/api";


type Status = "todo" | "doing" | "done";

type Task = {
  id: number;
  title: string;
  description: string | null;
  priority: string;
  status: Status;
};

type Related = { id: number; title: string; status: Status };

const nomeStatus: Record<Status, string> = {
  todo: "A fazer",
  doing: "Em andamento",
  done: "Concluída",
};

const columns: { id: Status; title: string }[] = [
  { id: "todo", title: "A fazer" },
  { id: "doing", title: "Em andamento" },
  { id: "done", title: "Concluída" },
];

export default function Kanban() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");
  const navigate = useNavigate();
  const user = getUser();
  const [novaTarefa, setNovaTarefa] = useState("");
  const [criando, setCriando] = useState(false);
  const isEditor = user?.role === "EDITOR";
  const [movendo, setMovendo] = useState<number | null>(null);
  const [arrastandoId, setArrastandoId] = useState<number | null>(null);
  const [colunaDestino, setColunaDestino] = useState<Status | null>(null);

  function sair() {
    clearToken();
    navigate("/login", { replace: true });
  }

  async function criarTarefa(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!novaTarefa.trim()) return;

    setErro("");
    setCriando(true);

    try {
      const task = await api<Task>("/tasks", {
        method: "POST",
        body: JSON.stringify({ title: novaTarefa }),
      });
      setTasks((atuais) => [...atuais, task]);
      setNovaTarefa("");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearToken();
        navigate("/login", { replace: true });
        return;
      }
      setErro(
        error instanceof ApiError
          ? error.message
          : "Não foi possível conectar à API.",
      );
    } finally {
      setCriando(false);
    }
  }

  async function moverTarefa(id: number, status: Status) {
    setErro("");
    setMovendo(id);

    try {
      const atualizada = await api<Task>(`/tasks/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setTasks((atuais) => atuais.map((t) => (t.id === id ? atualizada : t)));
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearToken();
        navigate("/login", { replace: true });
        return;
      }

      if (error instanceof ApiError) {
        const data = error.data as { blockers?: Related[]; dependents?: Related[] } | null;
        const itens = data?.blockers ?? data?.dependents ?? [];

        if (error.status === 409 || itens.length > 0) {
          toast.error(
            <div className="text-sm">
              <p className="font-medium">{error.message}</p>
              {itens.length > 0 && (
                <ul className="mt-1 list-disc pl-4 space-y-0.5 text-xs text-gray-600">
                  {itens.map((t) => (
                    <li key={t.id}>
                      #{t.id} {t.title} ({nomeStatus[t.status]})
                    </li>
                  ))}
                </ul>
              )}
            </div>,
            { duration: 5000 },
          );
        } else {
          setErro(error.message);
        }
      } else {
        setErro("Não foi possível conectar à API.");
      }
    } finally {
      setMovendo(null);
    }
  }

  function limparArraste() {
    setArrastandoId(null);
    setColunaDestino(null);
  }

  function aoIniciarArraste(e: DragEvent<HTMLDivElement>, task: Task) {
    if (!isEditor || movendo === task.id) {
      e.preventDefault();
      return;
    }

    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", String(task.id));
    setArrastandoId(task.id);
  }

  function aoArrastarSobreColuna(e: DragEvent<HTMLElement>, status: Status) {
    if (!isEditor || arrastandoId === null) return;

    const tarefaArrastada = tasks.find((t) => t.id === arrastandoId);
    if (!tarefaArrastada || tarefaArrastada.status === status) return;

    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (colunaDestino !== status) {
      setColunaDestino(status);
    }
  }

  function aoSairDaColuna(e: DragEvent<HTMLElement>, status: Status) {
    if (colunaDestino !== status) return;
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setColunaDestino(null);
    }
  }

  function aoSoltarNaColuna(e: DragEvent<HTMLElement>, status: Status) {
    e.preventDefault();

    const rawId = e.dataTransfer.getData("text/plain");
    const id = arrastandoId ?? (rawId ? Number(rawId) : NaN);
    limparArraste();

    if (!isEditor || !Number.isInteger(id)) return;

    const tarefa = tasks.find((t) => t.id === id);
    if (!tarefa || tarefa.status === status || movendo === id) return;

    void moverTarefa(id, status);
  }

  useEffect(() => {
    let ativo = true;

    api<Task[]>("/tasks")
      .then((data) => {
        if (ativo) setTasks(data);
      })
      .catch((error) => {
        if (error instanceof ApiError && error.status === 401) {
          clearToken();
          navigate("/login", { replace: true });
          return;
        }
        if (ativo) {
          setErro(
            error instanceof ApiError
              ? error.message
              : "Não foi possível conectar à API.",
          );
        }
      })
      .finally(() => {
        if (ativo) setCarregando(false);
      });

    return () => {
      ativo = false;
    };
  }, [navigate]);

  return (
    <main className="min-h-screen bg-[#FFF0F5] p-6 md:p-10">
      <div className="max-w-7xl mx-auto">
        <header className="mb-10">
          <div className="flex flex-wrap justify-end items-center gap-3 mb-6">
            {user && (
              <span className="text-xs font-medium text-gray-600 bg-white/80 border border-pink-200/80 px-3.5 py-1.5 rounded-full shadow-xs">
                {user.name} · {user.role === "EDITOR" ? "Editor" : "Leitor"}
              </span>
            )}
            {isEditor && (
              <Link
                to="/users"
                className="text-xs font-semibold text-[#DB4D87] bg-white hover:bg-pink-50 border border-pink-200 px-3.5 py-1.5 rounded-full transition-colors shadow-xs"
              >
                Usuários
              </Link>
            )}
            <button
              onClick={sair}
              className="text-xs font-semibold text-gray-500 hover:text-[#DB4D87] px-2.5 py-1.5 transition-colors cursor-pointer"
            >
              Sair
            </button>
          </div>

          <div className="text-center max-w-2xl mx-auto">
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight bg-linear-to-r from-[#DB4D87] via-[#E4669A] to-[#B8326A] bg-clip-text text-transparent">
              GPD Tasks
            </h1>
            <div className="mt-3 flex items-center justify-center gap-3">
              <span className="h-1 w-8 rounded-full bg-[#DB4D87]/30" />
              <h2 className="text-lg md:text-xl font-bold text-gray-800">
                Quadro de tarefas
              </h2>
              <span className="h-1 w-8 rounded-full bg-[#DB4D87]/30" />
            </div>
            <p className="text-sm md:text-base text-gray-500 mt-2">
              Organize e acompanhe suas atividades.
            </p>
          </div>
        </header>

        {isEditor && (
          <form
            onSubmit={criarTarefa}
            className="flex gap-2 mb-10 max-w-xl mx-auto bg-white p-2 rounded-xl shadow-sm border border-pink-100"
          >
            <input
              type="text"
              value={novaTarefa}
              onChange={(e) => setNovaTarefa(e.target.value)}
              placeholder="Digite uma nova tarefa..."
              className="flex-1 min-w-0 bg-transparent px-3 py-2 text-gray-800 placeholder:text-gray-400 outline-none"
            />
            <button
              type="submit"
              disabled={criando}
              className="bg-[#DB4D87] hover:bg-[#C33B73] disabled:opacity-60 text-white px-5 py-2.5 rounded-lg font-semibold transition-colors shadow-xs cursor-pointer"
            >
              + Adicionar
            </button>
          </form>
        )}
        {erro && (
          <div
            role="alert"
            className="mb-6 max-w-xl mx-auto text-center text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-4 py-3"
          >
            <p>{erro}</p>
          </div>
        )}

      {carregando ? (
        <p className="text-gray-500">Carregando tarefas...</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {columns.map((column) => {
            const doStatus = tasks.filter((task) => task.status === column.id);
            const podeSoltarAqui = colunaDestino === column.id;

            return (
              <section
                key={column.id}
                onDragOver={(e) => aoArrastarSobreColuna(e, column.id)}
                onDragLeave={(e) => aoSairDaColuna(e, column.id)}
                onDrop={(e) => aoSoltarNaColuna(e, column.id)}
                className={`rounded-xl p-4 min-h-80 border-2 transition-colors ${
                  podeSoltarAqui
                    ? "bg-[#F3DCE6] border-dashed border-[#DB4D87]"
                    : "bg-[#F8E9EF] border-transparent"
                }`}
              >
                <div className="flex justify-between items-center mb-5">
                  <h3 className="font-bold text-gray-700">{column.title}</h3>
                  <span className="bg-white text-[#DB4D87] rounded-full px-3 py-1 text-sm font-semibold">
                    {doStatus.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {doStatus.map((task) => {
                    const arrastando = arrastandoId === task.id;
                    const podeArrastar = isEditor && movendo !== task.id;

                    return (
                      <div
                        key={task.id}
                        draggable={podeArrastar}
                        onDragStart={(e) => aoIniciarArraste(e, task)}
                        onDragEnd={limparArraste}
                        className={`bg-white rounded-lg p-4 shadow-sm transition-opacity ${
                          podeArrastar ? "cursor-grab active:cursor-grabbing" : ""
                        } ${arrastando || movendo === task.id ? "opacity-50" : ""}`}
                      >
                        <p className="text-xs text-gray-400 mb-1">#{task.id}</p>
                        <h4 className="font-semibold mb-3">
                          <Link
                            to={`/task/${task.id}`}
                            draggable={false}
                            className="text-gray-800 hover:text-[#DB4D87]"
                          >
                            {task.title}
                          </Link>
                        </h4>
                        <span className="text-xs bg-pink-100 text-[#DB4D87] px-3 py-1 rounded-full">
                          {task.priority}
                        </span>

                        {isEditor && (
                          <div className="flex flex-wrap gap-2 mt-4">
                            {column.id !== "todo" && (
                              <button
                                disabled={movendo === task.id}
                                onClick={() => moverTarefa(task.id, column.id === "done" ? "doing" : "todo")}
                                className="text-xs text-gray-500 hover:text-[#DB4D87] disabled:opacity-50"
                              >
                                ← Voltar
                              </button>
                            )}

                            {column.id !== "done" && (
                              <button
                                disabled={movendo === task.id}
                                onClick={() => moverTarefa(task.id, column.id === "todo" ? "doing" : "done")}
                                className="text-xs text-[#DB4D87] font-semibold hover:text-[#C33B73] disabled:opacity-50"
                              >
                                Avançar →
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
      </div>
    </main>
  );
}
