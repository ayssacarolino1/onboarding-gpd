# GPD Tasks

Quadro kanban de tarefas feito no onboarding de desenvolvimento do GPD (SEEC/RN).
Editores criam e organizam as tarefas, Leitores só acompanham, e uma tarefa pode
ficar bloqueada até que outra seja concluída.

## Funcionalidades

- Login com e-mail e senha (JWT)
- Kanban com 3 colunas: A fazer, Em andamento e Concluída
- Página própria para cada tarefa, que abre direto pelo link `/task/:id`
- Bloqueio entre tarefas: uma tarefa só sai de "A fazer" quando todas as que a
  bloqueiam estão Concluídas, sem ciclos e sem bloqueios repetidos
- Gerenciamento de usuários (só Editor)

## Perfis

| Perfil | O que pode fazer |
|--------|------------------|
| Editor | Ver tudo, criar, editar, mover e excluir tarefas, criar e remover bloqueios, gerenciar usuários |
| Leitor | Ver o kanban e a página de cada tarefa. Qualquer outra ação é recusada pela API |

As permissões são garantidas no back-end, não apenas escondendo botões na tela.

## Tecnologias

- **Back-end** (`tasks-api`): Node.js, TypeScript, Express, Prisma, PostgreSQL, Vitest
- **Front-end** (`tasks-app`): React, TypeScript, Vite, Tailwind

## Como rodar

### Pré-requisitos

- Node.js 22
- pnpm
- PostgreSQL instalado localmente (porta 5432)

### 1. Clonar o repositório

```bash
git clone https://github.com/ayssacarolino01/onboarding-gpd.git
cd onboarding-gpd
```

### 2. Back-end (`tasks-api`)

```bash
cd tasks-api
pnpm install
cp .env.example .env
```

Abra o `.env` e preencha:

| Variável | Para que serve |
|----------|----------------|
| `DATABASE_URL` | Conexão com o PostgreSQL, por exemplo `postgresql://postgres:SUA_SENHA@localhost:5432/gpd_tasks` |
| `JWT_SECRET` | Chave usada para assinar os tokens de login. Use qualquer texto longo e aleatório |
| `SEED_EDITOR_EMAIL` | E-mail do primeiro Editor |
| `SEED_EDITOR_PASSWORD` | Senha do primeiro Editor |

Crie um banco chamado `gpd_tasks` no PostgreSQL e rode:

```bash
pnpm generate
pnpm prisma migrate deploy
pnpm seed
pnpm start
```

A API sobe em `http://localhost:3000`.

### 3. Front-end (`tasks-app`)

Em outro terminal:

```bash
cd tasks-app
pnpm install
pnpm dev
```

A tela abre em `http://localhost:5173`. Entre com o e-mail e a senha que você colocou em `SEED_EDITOR_EMAIL` e `SEED_EDITOR_PASSWORD`.
O front espera a API em `http://localhost:3000`. Se ela estiver em outro endereço, crie um arquivo `.env` em `tasks-app` com `VITE_API_URL=http://localhost:PORTA`.

### 4. Testes

```bash
cd tasks-api
pnpm test
```

## Decisões

### Framework da API
Escolhi **Express** por ser um projeto menor e ser uma framework que oferece mais autonomia, eu posso decidir como organizar as pastas, as rotas e a validação.
Descartei **NestJS** porque ele já traz uma estrutura pronta (módulos, decorators), que seria mais do que um projeto pequeno precisa e me daria menos liberdade para montar do meu jeito.

### Rotas
Organizei a API por recurso (`auth`, `tasks`, `users`), cada um em seu arquivo de rotas, todos sob o prefixo `/api`. O verbo HTTP diz a ação (`GET`, `POST`, `PATCH`, `DELETE`) e o caminho só tem substantivos.

Os bloqueios ficam dentro da tarefa (`/api/tasks/:id/blockers`), porque um bloqueio só existe ligado a uma tarefa. Mover de coluna é `PATCH /api/tasks/:id/status`, porque é alterar o status da tarefa.

As permissões são checadas em cada rota por dois middlewares: `requireAuth` (exige login) e `requireEditor` (exige perfil Editor). Assim o Leitor é barrado na API, mesmo chamando direto.

### Modelagem do bloqueio
Escolhi uma **tabela de ligação** (`TaskBlock`) com duas colunas, `blockerId` (a tarefa que bloqueia) e `blockedId` (a tarefa que espera), ambas apontando para `Task`. Cada linha significa "a #blockerId bloqueia a #blockedId". Assim uma tarefa pode esperar por várias e também bloquear várias.

Duas garantias vêm do próprio banco:
- `@@unique([blockerId, blockedId])`: o mesmo bloqueio não existe duas vezes. A API também confere antes e responde 409 com uma mensagem clara.
- `onDelete: Cascade` nas duas relações: ao excluir uma tarefa, o banco apaga os bloqueios dela e as tarefas que dependiam dela ficam livres (regra "excluir libera").

Bloquear a si mesma é recusado na API (400).

Descartei guardar o bloqueio **numa coluna da própria `Task`** (por exemplo `blockedById`), porque só caberia uma tarefa bloqueadora por tarefa, e o requisito é que uma tarefa possa esperar por várias.

### Detecção de ciclos
Escolhi **busca no código** (percorrer os bloqueios da tarefa e ver se volta a ela) porque é mais fácil de ler e de cobrir com testes no Vitest.

### Reabrir uma tarefa Concluída
Escolhi que **a API recusa a reabertura se alguma tarefa dependente já saiu de "A fazer"**, porque reabrir nesse caso deixaria tarefas em andamento ou concluídas esperando por algo que voltou a estar pendente.
Descartei mandar as dependentes de volta para "A fazer" automaticamente porque faria o usuário perder progresso sem querer.

### Onde guardar o token (front-end)
Escolhi **localStorage** porque o login sobrevive a um F5 e é simples de ler no front.
Descartei **cookie httpOnly** porque o projeto é pequeno e procurei a solução mais prática e fácil para começar.

### Front-end: requisições e estado
Escolhi usar o **`fetch`** nativo do navegador para chamar a API e o estado do próprio React (`useState`), sem biblioteca extra, porque o projeto é pequeno e assim fico com menos dependências para manter. Para as páginas usei `react-router-dom` e para os avisos na tela `react-hot-toast`.