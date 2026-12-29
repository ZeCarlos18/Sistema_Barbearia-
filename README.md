# 💇 Sistema de Barbearia

Sistema completo de agendamento e gerenciamento de horários para barbearias que visa diminuir o tempo de um cliente realizar um agendamento e otimizar o tempo do barbeiro.

## 🎯 Visão Geral

Principais funcionalidades:
- ✅ Agendamento de horários online
- ✅ Gerenciamento de horários dos barbeiros
- ✅ Interface para clientes
- ✅ Painel administrativo para barbeiros
- ✅ API REST robusta

## 👥 Equipe

| Papel | Membro |
|-------|--------|
| Scrum Master | Teógenes Antonio |
| Product Owner & Front-end | João Vitor Maia |
| Back-end | Caique de Souza |
| Back-end | José Carlos |
| Front-end | Matheus |
| Testes | Nicolas Dias|

## 🛠️ Tecnologias

- **Front-end**: React v19.2.5, HTML, CSS, JavaScript
- **Back-end**: Node.js v24.14.1 + Express.js v4.22.1
- **Banco de dados**: MySQL
- **Ferramentas**: npm, nodemon, CORS, dotenv


## 🚀 Guia de Instalação (Passo a Passo)

### 📋 Pré-requisitos

Você precisará ter instalado na sua máquina:

- **Node.js** (v24.14.1 ou superior) - [Download](https://nodejs.org/)
  - npm já vem incluído com o Node.js
- **MySQL** (v5.7 ou superior) - [Download](https://www.mysql.com/downloads/)
- **Git** (opcional, para clonar o repositório)

Para verificar se você tem tudo instalado, execute:
```bash
node --version    # Deve retornar v24.14.1 ou superior
npm --version     # Deve retornar 10.0.0 ou superior
mysql --version   # Deve retornar 5.7 ou superior
```

---

### 📥 Passo 1: Clone o Repositório

```bash
git clone <URL-do-repositorio>
cd Sistema_Barbearia
```

Ou, se já tiver os arquivos localmente, navegue até a pasta:
```bash
cd d:\Xampp\htdocs\Vs_Code\Sistema_Barbearia
```

---

### ⚙️ Passo 2: Instale as Dependências do Backend

```bash
cd backend
npm install
```

Este comando irá instalar todas as dependências necessárias:
- Express.js
- CORS
- Body-parser
- Dotenv
- MySQL2
- Nodemon (para desenvolvimento)

---

### ⚙️ Passo 3: Instale as Dependências do Frontend

Abra um **novo terminal** e execute:

```bash
cd frontend
npm install
```

Este comando irá instalar:
- React v19.2.5
- React DOM
- React Scripts
- Testing libraries

---

### 🔐 Passo 4: Configure as Variáveis de Ambiente

#### Para o Backend:

1. Navegue até a pasta backend:
```bash
cd backend
```

2. Copie o arquivo `.env.example` para `.env`:
```bash
cp .env.example .env
# Ou manualmente, crie um arquivo `.env` com o conteúdo:
```

3. Abra o arquivo `.env` e configure as credenciais do MySQL:
```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=
DB_NAME=barbearia_db
NODE_ENV=development
PORT=3001
JWT_SECRET=your-secret-key

# URL do frontend - usada para montar o link do e-mail de recuperação de senha
FRONTEND_URL=http://localhost:3000

# SMTP para envio de e-mail (exemplo com Gmail)
# SMTP_PASS deve ser uma "Senha de app" do Google, nunca a senha da conta
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=seuemail@gmail.com
SMTP_PASS=senha_de_app_de_16_digitos
MAIL_FROM_NAME=Barbearia
MAIL_FROM_ADDRESS=seuemail@gmail.com
RESET_TOKEN_EXPIRES_MINUTES=30
```

**Nota**: Se seu MySQL tem senha, adicione em `DB_PASSWORD`

**Horários**: a agenda segue o relógio de Fortaleza, qualquer que seja o fuso do servidor ou do
banco. No código, use `backend/src/utils/shopTime.js` para saber que dia e que horas são na
barbearia.

**Recuperação de senha**: o usuário pede o link em `/recover`, recebe um e-mail com um
link para `/reset-password?token=...` e define a nova senha. O token fica salvo em hash
(SHA-256) na tabela `password_resets`, expira em 30 minutos e é de uso único.

---

### Backend
```bash
cd backend
npm install
npm run setup        # Cria o banco e aplica as migrações que faltam
npm run seed         # Popula com dados de teste (executar uma única vez)
npm run dev          # Servidor em modo desenvolvimento na porta 3001
npm start            # Servidor em modo produção
```

### Frontend
```bash
cd frontend
npm install
npm start            # App na porta 3000 (modo desenvolvimento)
npm run build        # Build otimizado para produção
```

---

## 📦 Dependências

- **Node.js** 14+
- **MySQL/MariaDB** (XAMPP)
- **npm** ou **yarn**

---

## 🔐 Credenciais de Teste

| Tipo | Email | Senha |
|------|-------|-------|
| Barbeiro | lucas@barber.com | password123 |
| Barbeiro | felipe@barber.com | password123 |
| Barbeiro | rafael@barber.com | password123 |
| Cliente | teste2@test.com | password123 |
| Cliente | cliente@test.com | password123 |
|Admin | admin@gmail.com | admin123 |

## ▶️ Como Executar o Projeto

### 🚀 Inicialização Rápida (Recomendado)

#### Pré-requisitos antes de começar:
1. **MySQL rodando** - Abra XAMPP Control Panel e inicie o MySQL
2. **Banco configurado** - Execute uma vez (se não fez ainda):
   ```bash
   cd backend
   npm run setup
   ```

### 🚀 Alternativa: Iniciar Manualmente (Se Preferir)

#### Terminal 1 - Backend:
```bash
cd backend
npm run dev
```

#### Terminal 2 - Frontend (em novo terminal):
```bash
cd frontend
npm start
```



---

## 📝 Scripts Disponíveis

### Raiz do Projeto (`/`)

```bash
npm start           # 🚀 Inicia backend e frontend simultaneamente
npm run dev         # 🚀 Mesmo que npm start
npm run dev:backend # Inicia apenas o backend
npm run dev:frontend # Inicia apenas o frontend
npm run install:all # Instala dependências em backend e frontend
```

### Backend (`backend/`)

```bash
npm install        # Instala as dependências
npm run setup      # 🔧 Cria o banco e aplica as migrações que faltam
npm run seed       # 🌱 Popula com dados de teste (executar UMA VEZ!)
npm run dev        # 🚀 Inicia com nodemon (recarregamento automático)
npm start          # Inicia o servidor em produção
npm test           # Testa a API (precisa do MySQL ligado)
```

**IMPORTANTE - Ordem de execução:**
1. `npm install` - Instalar dependências
2. `npm run setup` - Criar tabelas
3. `npm run seed` - Popular com dados de teste

**Migrações:** a estrutura do banco fica em `backend/migrations/`, em arquivos numerados.
- `boot/`: só acrescenta tabelas e colunas. É aplicada quando o servidor inicia.
- `manual/`: muda ou remove o que já existe. É aplicada só pelo `npm run setup`; em um banco com dados, faça um backup antes.

Para mudar a estrutura, crie um arquivo novo com o próximo número. Não edite uma migração já publicada.

**Testes:** ficam em `backend/tests/api/`, um arquivo por assunto, listados em `backend/tests/api.test.js`.
O `npm test` usa o servidor, o usuário e a senha do `.env`, mas cria um banco só para ele
(`<DB_NAME>_test`) e o apaga no fim. Nenhum e-mail é enviado, e só funciona com `DB_HOST` local.
Para rodar uma parte: `npm test -- --test-name-pattern="Fila de espera"`.

### Frontend (`frontend/`)

```bash
npm start          # 🚀 Inicia servidor de desenvolvimento (porta 3000)
npm run build      # 📦 Cria build otimizado para produção
npm test           # Executar testes
```

- Comando para rodar o Frontend: npm start dev
- Instalar a biblioteca de ícones: npm install react-icons



## 📡 Respostas da API

- **Sucesso:** `{ "success": true, "data": ... }`. Sem conteúdo, `data` vem `null`.
- **Falha:** `{ "success": false, "message": "...", "error": { "code": "NOT_FOUND", "message": "..." } }`.
  A tela decide pelo `code`; `message` é o texto para a pessoa.
- **Valores** em reais vêm como número.
- **Listas por página:** `GET /api/notifications`, `GET /api/appointments/my` e `GET /api/appointments`
  aceitam `?page=1&limit=20` (até 100) e respondem também com
  `"meta": { "page": 1, "limit": 20, "total": 57 }`. Sem esses parâmetros, vem a lista inteira.

**Vários serviços no mesmo horário:** ao marcar, no registro manual e na fila de espera, mande
`"serviceIds": [2, 5]` (de 1 a 10, sem repetir) no lugar de `serviceId`. Os tempos e os preços se somam em um
agendamento só. Em `GET /api/available-times?...&serviceIds=2,5`, o horário com `freeMinutes` está livre, mas
não dá tempo de fazer tudo até o próximo compromisso.

O formato é garantido em `backend/src/middlewares/responseFormat.js`, e a paginação fica em
`backend/src/utils/pagination.js`.

---

## ⏰ Rotinas Automáticas

O servidor confere a cada minuto os lembretes, as ofertas vencidas da fila de espera e os
atendimentos que terminaram. Com mais de um servidor no mesmo banco, só um faz cada rotina por vez.

Se a hospedagem suspende o servidor por inatividade, as rotinas param com ele. Para evitar isso:

1. Defina `JOBS_SECRET` no servidor, com um texto longo e aleatório.
2. Em um agendador externo (por exemplo, cron-job.org), programe a cada 5 minutos:

```
POST https://<endereço da API>/api/jobs/run
Authorization: Bearer <JOBS_SECRET>
```

A chamada acorda o servidor e executa o que ficou para trás. A resposta traz `done`, `busy` (outro
servidor está na rotina) ou `failed` para cada rotina. Sem `JOBS_SECRET`, a rota recusa todo mundo.

**Limpeza dos dados antigos.** Com `RETENTION_DAYS=90`, uma vez por dia o servidor apaga as
notificações e as filas de espera de mais de 90 dias e os links de senha vencidos. Agendamentos nunca
são apagados. O que sai não volta: antes de definir o valor em um banco em uso, faça um
[backup](docs/BACKUP.md). Sem `RETENTION_DAYS`, nada é apagado.

---

## 📄 Documentos Importantes

- [Backup e restauração do banco](docs/BACKUP.md)
- [Documento de Visão](https://www.notion.so/Documento-de-Vis-o-334f661c202b804ea8cccdd2d5f397a1?pvs=21)
