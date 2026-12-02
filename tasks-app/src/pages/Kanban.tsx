import { useEffect, useState } from "react";
import type { FormEvent } from "react";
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
  const [relacionadas, setRelacionadas] = useState<Related[]>([]);
  const [movendo, setMovendo] = useState<number | null>(null);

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
    setRelacionadas([]);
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
        setErro(error.message);
        const data = error.data as { blockers?: Related[]; dependents?: Related[] } | null;
        setRelacionadas(data?.blockers ?? data?.dependents ?? []);
      } else {
        setErro("Não foi possível conectar à API.");
      }
    } finally {
      setMovendo(null);
    }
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
      <header className="flex justify-between items-center mb-10">
        <h1 className="text-3xl font-bold text-[#DB4D87]">GPD Tasks</h1>

        <div className="flex items-center gap-4">
          {user && (
            <span className="text-sm text-gray-600">
              {user.name} · {user.role === "EDITOR" ? "Editor" : "Leitor"}
            </span>
          )}
          {isEditor && (
            <Link to="/users" className="text-sm text-[#DB4D87] font-semibold hover:text-[#C33B73]">
              Usuários
            </Link>
          )}
          <button
            onClick={sair}
            className="text-sm text-[#DB4D87] font-semibold hover:text-[#C33B73]"
          >
            Sair
          </button>
        </div>
      </header>

      <div className="mb-8">
        <h2 className="text-2xl font-bold text-gray-800">Quadro de tarefas</h2>
        <p className="text-gray-500 mt-2">Organize e acompanhe suas atividades.</p>
      </div>

      {isEditor && (
        <form onSubmit={criarTarefa} className="flex gap-2 mb-8 max-w-lg">
          <input
            type="text"
            value={novaTarefa}
            onChange={(e) => setNovaTarefa(e.target.value)}
            placeholder="Digite uma nova tarefa..."
            className="flex-1 min-w-0 bg-white border border-gray-300 rounded-lg px-4 py-3 outline-none focus:border-[#DB4D87]"
          />
          <button
            type="submit"
            disabled={criando}
            className="bg-[#DB4D87] hover:bg-[#C33B73] disabled:opacity-60 text-white px-5 py-3 rounded-lg font-semibold transition-colors"
          >
            + Adicionar
          </button>
        </form>
      )}
      {erro && (
        <div role="alert" className="mb-6 text-sm text-red-600">
          <p>{erro}</p>
          {relacionadas.length > 0 && (
            <ul className="mt-1 list-disc pl-5">
              {relacionadas.map((t) => (
                <li key={t.id}>
                  #{t.id} {t.title} ({nomeStatus[t.status]})
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {carregando ? (
        <p className="text-gray-500">Carregando tarefas...</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {columns.map((column) => {
            const doStatus = tasks.filter((task) => task.status === column.id);

            return (
              <section key={column.id} className="bg-[#F8E9EF] rounded-xl p-4 min-h-80">
                <div className="flex justify-between items-center mb-5">
                  <h3 className="font-bold text-gray-700">{column.title}</h3>
                  <span className="bg-white text-[#DB4D87] rounded-full px-3 py-1 text-sm font-semibold">
                    {doStatus.length}
                  </span>
                </div>

                <div className="space-y-3">
                  {doStatus.map((task) => (
                    <div key={task.id} className="bg-white rounded-lg p-4 shadow-sm">
                      <p className="text-xs text-gray-400 mb-1">#{task.id}</p>
                      <h4 className="font-semibold mb-3">
                        <Link to={`/task/${task.id}`} className="text-gray-800 hover:text-[#DB4D87]">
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
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}