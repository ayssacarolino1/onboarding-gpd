import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError, clearToken, getUser } from "../lib/api";

type Related = { id: number; title: string; status: "todo" | "doing" | "done" };

type Task = {
  id: number;
  title: string;
  description: string | null;
  priority: string;
  status: "todo" | "doing" | "done";
  createdAt: string;
  blockedBy: Related[];
  blocks: Related[];
};

const nomeStatus = {
  todo: "A fazer",
  doing: "Em andamento",
  done: "Concluída",
};

function ListaRelacionadas({
  titulo,
  vazio,
  tarefas,
  onRemover,
}: {
  titulo: string;
  vazio: string;
  tarefas: Related[];
  onRemover?: (tarefa: Related) => void;
}) {
  return (
    <section className="mt-8">
      <h2 className="text-sm font-bold text-gray-700 mb-2">{titulo}</h2>
      {tarefas.length === 0 ? (
        <p className="text-sm text-gray-500">{vazio}</p>
      ) : (
        <ul className="space-y-1">
          {tarefas.map((t) => (
            <li key={t.id} className="text-sm flex items-center gap-3">
              <span>
                <Link to={`/task/${t.id}`} className="text-[#DB4D87] hover:text-[#C33B73]">
                  #{t.id} {t.title}
                </Link>{" "}
                <span className="text-gray-500">({nomeStatus[t.status]})</span>
              </span>
              {onRemover && (
                <button
                  type="button"
                  onClick={() => onRemover(t)}
                  className="text-xs text-gray-500 hover:text-red-600"
                >
                  Remover
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function TaskPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [task, setTask] = useState<Task | null>(null);
  const [erro, setErro] = useState("");
  const [carregando, setCarregando] = useState(true);
  const [recarregar, setRecarregar] = useState(0);
  const [todas, setTodas] = useState<Related[]>([]);
  const [escolhida, setEscolhida] = useState("");
  const [bloqueando, setBloqueando] = useState(false);
  const [erroBloqueio, setErroBloqueio] = useState("");
  const isEditor = getUser()?.role === "EDITOR";
  const [editando, setEditando] = useState(false);
  const [novoTitulo, setNovoTitulo] = useState("");
  const [novaDescricao, setNovaDescricao] = useState("");
  const [novaPrioridade, setNovaPrioridade] = useState("Média");
  const [salvando, setSalvando] = useState(false);
  const [erroEdicao, setErroEdicao] = useState("");
  const [excluindo, setExcluindo] = useState(false);

  useEffect(() => {
    let ativo = true;
    setCarregando(true);
    setErro("");

    api<Task>(`/tasks/${id}`)
      .then((data) => {
        if (ativo) setTask(data);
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
  }, [id, navigate, recarregar]);

  useEffect(() => {
    if (!isEditor) return;
    api<Related[]>("/tasks")
      .then(setTodas)
      .catch(() => setTodas([]));
  }, [isEditor]);

  async function bloquear(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!escolhida) return;

    setErroBloqueio("");
    setBloqueando(true);

    try {
      await api(`/tasks/${id}/blockers`, {
        method: "POST",
        body: JSON.stringify({ blockerId: Number(escolhida) }),
      });
      setEscolhida("");
      setRecarregar((n) => n + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearToken();
        navigate("/login", { replace: true });
        return;
      }
      setErroBloqueio(
        error instanceof ApiError
          ? error.message
          : "Não foi possível conectar à API.",
      );
    } finally {
      setBloqueando(false);
    }
  }

  async function removerBloqueio(blockerId: number, blockedId: number) {
    setErroBloqueio("");

    try {
      await api(`/tasks/${blockedId}/blockers/${blockerId}`, { method: "DELETE" });
      setRecarregar((n) => n + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearToken();
        navigate("/login", { replace: true });
        return;
      }
      setErroBloqueio(
        error instanceof ApiError
          ? error.message
          : "Não foi possível conectar à API.",
      );
    }
  }

  function iniciarEdicao() {
    if (!task) return;
    setNovoTitulo(task.title);
    setNovaDescricao(task.description ?? "");
    setNovaPrioridade(task.priority);
    setErroEdicao("");
    setEditando(true);
  }

  async function salvarEdicao(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErroEdicao("");
    setSalvando(true);

    try {
      await api(`/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          title: novoTitulo,
          description: novaDescricao,
          priority: novaPrioridade,
        }),
      });
      setEditando(false);
      setRecarregar((n) => n + 1);
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearToken();
        navigate("/login", { replace: true });
        return;
      }
      setErroEdicao(
        error instanceof ApiError
          ? error.message
          : "Não foi possível conectar à API.",
      );
    } finally {
      setSalvando(false);
    }
  }

  async function excluirTarefa() {
    if (!task) return;

    const aviso =
      task.blocks.length > 0
        ? `Excluir a tarefa #${task.id}? As ${task.blocks.length} tarefa(s) que dependem dela serão liberadas.`
        : `Excluir a tarefa #${task.id}? Esta ação não pode ser desfeita.`;

    if (!window.confirm(aviso)) return;

    setErroEdicao("");
    setExcluindo(true);

    try {
      await api(`/tasks/${task.id}`, { method: "DELETE" });
      navigate("/", { replace: true });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearToken();
        navigate("/login", { replace: true });
        return;
      }
      setErroEdicao(
        error instanceof ApiError
          ? error.message
          : "Não foi possível conectar à API.",
      );
      setExcluindo(false);
    }
  }

  const opcoes = task
    ? todas.filter(
      (t) => t.id !== task.id && !task.blockedBy.some((b) => b.id === t.id),
    )
    : [];

  return (
    <main className="min-h-screen bg-[#FFF0F5] p-6 md:p-10">
      <Link to="/" className="text-sm text-[#DB4D87] font-semibold hover:text-[#C33B73]">
        ← Voltar ao quadro
      </Link>

      <div className="mt-6 max-w-2xl bg-white rounded-2xl shadow-lg p-8">
        {carregando && <p className="text-gray-500">Carregando tarefa...</p>}

        {erro && (
          <p role="alert" className="text-sm text-red-600">
            {erro}
          </p>
        )}

        {task && (
          <>
            {editando ? (
              <form onSubmit={salvarEdicao} className="space-y-3">
                <p className="text-sm text-gray-400">Tarefa #{task.id}</p>

                <input
                  type="text"
                  value={novoTitulo}
                  onChange={(e) => setNovoTitulo(e.target.value)}
                  required
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-lg font-semibold outline-none focus:border-[#DB4D87]"
                />

                <select
                  value={novaPrioridade}
                  onChange={(e) => setNovaPrioridade(e.target.value)}
                  className="bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#DB4D87]"
                >
                  <option value="Alta">Alta</option>
                  <option value="Média">Média</option>
                  <option value="Baixa">Baixa</option>
                </select>

                <textarea
                  value={novaDescricao}
                  onChange={(e) => setNovaDescricao(e.target.value)}
                  rows={5}
                  placeholder="Descrição"
                  className="w-full border border-gray-300 rounded-lg px-4 py-2 text-sm outline-none focus:border-[#DB4D87]"
                />

                {erroEdicao && (
                  <p role="alert" className="text-sm text-red-600">
                    {erroEdicao}
                  </p>
                )}

                <div className="flex gap-3">
                  <button
                    type="submit"
                    disabled={salvando}
                    className="bg-[#DB4D87] hover:bg-[#C33B73] disabled:opacity-60 text-white px-5 py-2 rounded-lg text-sm font-semibold transition-colors"
                  >
                    {salvando ? "Salvando..." : "Salvar"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditando(false)}
                    className="text-sm text-gray-500 hover:text-gray-700"
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            ) : (
              <>
                <p className="text-sm text-gray-400 mb-1">Tarefa #{task.id}</p>
                <h1 className="text-2xl font-bold text-gray-800 mb-4">{task.title}</h1>

                <div className="flex flex-wrap gap-2 mb-6">
                  <span className="text-xs bg-pink-100 text-[#DB4D87] px-3 py-1 rounded-full">
                    {task.priority}
                  </span>
                  <span className="text-xs bg-gray-100 text-gray-600 px-3 py-1 rounded-full">
                    {nomeStatus[task.status]}
                  </span>
                </div>

                <p className="text-gray-700 whitespace-pre-wrap">
                  {task.description || "Sem descrição."}
                </p>

                {isEditor && (
                  <div className="mt-4 flex gap-4">
                    <button
                      type="button"
                      onClick={iniciarEdicao}
                      className="text-sm text-[#DB4D87] font-semibold hover:text-[#C33B73]"
                    >
                      Editar tarefa
                    </button>
                    <button
                      type="button"
                      onClick={excluirTarefa}
                      disabled={excluindo}
                      className="text-sm text-gray-500 hover:text-red-600 disabled:opacity-50"
                    >
                      Excluir tarefa
                    </button>
                  </div>
                )}

                {erroEdicao && !editando && (
                  <p role="alert" className="mt-2 text-sm text-red-600">
                    {erroEdicao}
                  </p>
                )}
              </>
            )}

            <ListaRelacionadas
              titulo="Espera por"
              vazio="Nenhuma tarefa bloqueia esta."
              tarefas={task.blockedBy}
              onRemover={isEditor ? (t) => removerBloqueio(t.id, task.id) : undefined}
            />
            <ListaRelacionadas
              titulo="Bloqueia"
              vazio="Esta tarefa não bloqueia nenhuma outra."
              tarefas={task.blocks}
              onRemover={isEditor ? (t) => removerBloqueio(task.id, t.id) : undefined}
            />

            {isEditor && (
              <form onSubmit={bloquear} className="mt-8 border-t border-gray-100 pt-6">
                <h2 className="text-sm font-bold text-gray-700 mb-2">
                  Bloquear esta tarefa até que eu conclua outra
                </h2>

                <div className="flex gap-2">
                  <select
                    value={escolhida}
                    onChange={(e) => setEscolhida(e.target.value)}
                    className="flex-1 min-w-0 bg-white border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#DB4D87]"
                  >
                    <option value="">Escolha a tarefa que precisa ser concluída antes...</option>
                    {opcoes.map((t) => (
                      <option key={t.id} value={t.id}>
                        #{t.id} {t.title}
                      </option>
                    ))}
                  </select>

                  <button
                    type="submit"
                    disabled={!escolhida || bloqueando}
                    className="bg-[#DB4D87] hover:bg-[#C33B73] disabled:opacity-60 text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors"
                  >
                    Bloquear
                  </button>
                </div>

                {erroBloqueio && (
                  <p role="alert" className="mt-2 text-sm text-red-600">
                    {erroBloqueio}
                  </p>
                )}
              </form>
            )}

            <p className="text-xs text-gray-400 mt-6">
              Criada em {new Date(task.createdAt).toLocaleDateString("pt-BR")}
            </p>
          </>
        )}
      </div>
    </main>
  );
}