import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { api, ApiError, clearToken } from "../lib/api";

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
}: {
  titulo: string;
  vazio: string;
  tarefas: Related[];
}) {
  return (
    <section className="mt-8">
      <h2 className="text-sm font-bold text-gray-700 mb-2">{titulo}</h2>
      {tarefas.length === 0 ? (
        <p className="text-sm text-gray-500">{vazio}</p>
      ) : (
        <ul className="space-y-1">
          {tarefas.map((t) => (
            <li key={t.id} className="text-sm">
              <Link to={`/task/${t.id}`} className="text-[#DB4D87] hover:text-[#C33B73]">
                #{t.id} {t.title}
              </Link>{" "}
              <span className="text-gray-500">({nomeStatus[t.status]})</span>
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
  }, [id, navigate]);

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
              {task.description ?? "Sem descrição."}
            </p>

            <ListaRelacionadas
              titulo="Espera por"
              vazio="Nenhuma tarefa bloqueia esta."
              tarefas={task.blockedBy}
            />
            <ListaRelacionadas
              titulo="Bloqueia"
              vazio="Esta tarefa não bloqueia nenhuma outra."
              tarefas={task.blocks}
            />

            <p className="text-xs text-gray-400 mt-6">
              Criada em {new Date(task.createdAt).toLocaleDateString("pt-BR")}
            </p>
          </>
        )}
      </div>
    </main>
  );
}