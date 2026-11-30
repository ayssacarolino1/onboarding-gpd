import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, ApiError, clearToken, getUser } from "../lib/api";

type Status = "todo" | "doing" | "done";

type Task = {
  id: number;
  title: string;
  description: string | null;
  priority: string;
  status: Status;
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

  function sair() {
    clearToken();
    navigate("/login", { replace: true });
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

      {erro && (
        <p role="alert" className="mb-6 text-sm text-red-600">
          {erro}
        </p>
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
                      <h4 className="font-semibold text-gray-800 mb-3">{task.title}</h4>
                      <span className="text-xs bg-pink-100 text-[#DB4D87] px-3 py-1 rounded-full">
                        {task.priority}
                      </span>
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