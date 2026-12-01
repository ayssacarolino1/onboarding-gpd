import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { api, ApiError, clearToken, getUser, setUser } from "../lib/api";
import type { User } from "../lib/api";

export default function Users() {
    const [users, setUsers] = useState<User[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState("");
    const [nome, setNome] = useState("");
    const [email, setEmail] = useState("");
    const [senha, setSenha] = useState("");
    const [criando, setCriando] = useState(false);
    const navigate = useNavigate();
    const [ocupado, setOcupado] = useState<number | null>(null);
    const eu = getUser();
    const [editandoId, setEditandoId] = useState<number | null>(null);
    const [edNome, setEdNome] = useState("");
    const [edEmail, setEdEmail] = useState("");
    const [edSenha, setEdSenha] = useState("");

    function tratarErro(error: unknown) {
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
    }

    useEffect(() => {
        let ativo = true;

        api<User[]>("/users")
            .then((data) => {
                if (ativo) setUsers(data);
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

    async function criarUsuario(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        setErro("");
        setCriando(true);

        try {
            const resposta = await api<{ user: User }>("/auth/cadastro", {
                method: "POST",
                body: JSON.stringify({ name: nome, email, password: senha }),
            });
            setUsers((atuais) => [...atuais, resposta.user]);
            setNome("");
            setEmail("");
            setSenha("");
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

    async function trocarPerfil(id: number, role: User["role"]) {
        setErro("");
        setOcupado(id);

        try {
            const atualizado = await api<User>(`/users/${id}`, {
                method: "PATCH",
                body: JSON.stringify({ role }),
            });
            setUsers((atuais) => atuais.map((u) => (u.id === id ? atualizado : u)));
        } catch (error) {
            tratarErro(error);
        } finally {
            setOcupado(null);
        }
    }

    async function excluir(u: User) {
        if (!window.confirm(`Excluir ${u.name}? Esta ação não pode ser desfeita.`)) return;

        setErro("");
        setOcupado(u.id);

        try {
            await api(`/users/${u.id}`, { method: "DELETE" });
            setUsers((atuais) => atuais.filter((x) => x.id !== u.id));
        } catch (error) {
            tratarErro(error);
        } finally {
            setOcupado(null);
        }
    }

    function iniciarEdicao(u: User) {
        setErro("");
        setEditandoId(u.id);
        setEdNome(u.name);
        setEdEmail(u.email);
        setEdSenha("");
    }

    async function salvarEdicao(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();
        if (editandoId === null) return;

        setErro("");
        setOcupado(editandoId);

        const dados: { name: string; email: string; password?: string } = {
            name: edNome,
            email: edEmail,
        };
        if (edSenha) dados.password = edSenha;

        try {
            const atualizado = await api<User>(`/users/${editandoId}`, {
                method: "PATCH",
                body: JSON.stringify(dados),
            });
            setUsers((atuais) => atuais.map((u) => (u.id === atualizado.id ? atualizado : u)));
            if (atualizado.id === eu?.id) setUser(atualizado);
            setEditandoId(null);
        } catch (error) {
            tratarErro(error);
        } finally {
            setOcupado(null);
        }
    }

    return (
        <main className="min-h-screen bg-[#FFF0F5] p-6 md:p-10">
            <Link to="/" className="text-sm text-[#DB4D87] font-semibold hover:text-[#C33B73]">
                ← Voltar ao quadro
            </Link>

            <h1 className="mt-6 text-2xl font-bold text-gray-800">Usuários</h1>

            <form
                onSubmit={criarUsuario}
                className="mt-6 max-w-2xl bg-white rounded-2xl shadow-lg p-6 space-y-3"
            >
                <h2 className="text-sm font-bold text-gray-700">Cadastrar usuário</h2>

                <input
                    type="text"
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Nome"
                    required
                    className="w-full border border-gray-300 rounded-lg px-4 py-2 outline-none focus:border-[#DB4D87]"
                />
                <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="E-mail"
                    required
                    className="w-full border border-gray-300 rounded-lg px-4 py-2 outline-none focus:border-[#DB4D87]"
                />
                <input
                    type="password"
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    placeholder="Senha (mínimo 8 caracteres)"
                    autoComplete="new-password"
                    minLength={8}
                    required
                    className="w-full border border-gray-300 rounded-lg px-4 py-2 outline-none focus:border-[#DB4D87]"
                />

                <button
                    type="submit"
                    disabled={criando}
                    className="bg-[#DB4D87] hover:bg-[#C33B73] disabled:opacity-60 text-white px-5 py-2 rounded-lg font-semibold transition-colors"
                >
                    {criando ? "Cadastrando..." : "Cadastrar"}
                </button>

                <p className="text-xs text-gray-500">
                    Todo usuário novo começa como Leitor.
                </p>
            </form>

            {erro && (
                <p role="alert" className="mt-4 text-sm text-red-600">
                    {erro}
                </p>
            )}

            <div className="mt-8 max-w-2xl bg-white rounded-2xl shadow-lg p-6">
                {carregando ? (
                    <p className="text-gray-500">Carregando usuários...</p>
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {users.map((u) =>
                            editandoId === u.id ? (
                                <li key={u.id} className="py-3">
                                    <form onSubmit={salvarEdicao} className="space-y-2">
                                        <input
                                            type="text"
                                            value={edNome}
                                            onChange={(e) => setEdNome(e.target.value)}
                                            placeholder="Nome"
                                            required
                                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#DB4D87]"
                                        />
                                        <input
                                            type="email"
                                            value={edEmail}
                                            onChange={(e) => setEdEmail(e.target.value)}
                                            placeholder="E-mail"
                                            required
                                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#DB4D87]"
                                        />
                                        <input
                                            type="password"
                                            value={edSenha}
                                            onChange={(e) => setEdSenha(e.target.value)}
                                            placeholder="Nova senha (deixe vazio para manter a atual)"
                                            autoComplete="new-password"
                                            minLength={8}
                                            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm outline-none focus:border-[#DB4D87]"
                                        />
                                        <div className="flex gap-3">
                                            <button
                                                type="submit"
                                                disabled={ocupado === u.id}
                                                className="bg-[#DB4D87] hover:bg-[#C33B73] disabled:opacity-60 text-white px-4 py-1.5 rounded-lg text-sm font-semibold transition-colors"
                                            >
                                                Salvar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditandoId(null)}
                                                className="text-sm text-gray-500 hover:text-gray-700"
                                            >
                                                Cancelar
                                            </button>
                                        </div>
                                    </form>
                                </li>
                            ) : (
                                <li key={u.id} className="py-3 flex justify-between gap-4 text-sm">
                                    <span>
                                        <span className="font-semibold text-gray-800">{u.name}</span>
                                        <span className="block text-gray-500">{u.email}</span>
                                    </span>

                                    <div className="flex items-center gap-3 h-fit">
                                        {u.id === eu?.id ? (
                                            <span className="text-xs bg-pink-100 text-[#DB4D87] px-3 py-1 rounded-full">
                                                {u.role === "EDITOR" ? "Editor" : "Leitor"} (você)
                                            </span>
                                        ) : (
                                            <select
                                                value={u.role}
                                                disabled={ocupado === u.id}
                                                onChange={(e) => trocarPerfil(u.id, e.target.value as User["role"])}
                                                className="bg-white border border-gray-300 rounded-lg px-2 py-1 text-xs outline-none focus:border-[#DB4D87]"
                                            >
                                                <option value="LEITOR">Leitor</option>
                                                <option value="EDITOR">Editor</option>
                                            </select>
                                        )}

                                        <button
                                            type="button"
                                            onClick={() => iniciarEdicao(u)}
                                            className="text-xs text-[#DB4D87] font-semibold hover:text-[#C33B73]"
                                        >
                                            Editar
                                        </button>

                                        {u.id !== eu?.id && (
                                            <button
                                                type="button"
                                                disabled={ocupado === u.id}
                                                onClick={() => excluir(u)}
                                                className="text-xs text-gray-500 hover:text-red-600 disabled:opacity-50"
                                            >
                                                Excluir
                                            </button>
                                        )}
                                    </div>
                                </li>
                            ),
                        )}
                    </ul>
                )}
            </div>
        </main>
    );
}