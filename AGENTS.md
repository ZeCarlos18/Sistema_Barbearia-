# AGENTS.md — Sistema de Barbearia (Barber Pro)

Guia para quem desenvolve com assistente de IA neste repositório. Leia antes de alterar qualquer coisa.

## 1. Projeto
App web de agendamento para barbearias, com três papéis: cliente, barbeiro e barbeiro chefe (admin).
- **Front-end:** React (Create React App), React Router, react-icons. Pasta `frontend/`.
- **Back-end:** Node.js + Express, MySQL via `mysql2`, JWT, bcryptjs. Pasta `backend/`.
- **Estrutura:** `backend/src/{routes,controllers,services,models,middlewares,utils}`, `frontend/src/{views,components,services,utils,styles,hooks}`.
- **Comandos reais:**
  - raiz: `npm run dev` (back+front juntos), `npm run dev:backend`, `npm run dev:frontend`, `npm run install:all`, `npm run seed`.
  - backend: `npm run setup` (cria o banco e aplica as migrações de `backend/migrations/`), `npm run seed`, `npm run dev`, `npm start`, `npm test` (testa a API em um banco local só dele).
  - frontend: `npm start`, `npm run build`, `npm test`.
  - (obs.: `npm start` na raiz sobe só o backend — use `npm run dev` para os dois.)

## 2. Identificação (faça primeiro)
No início da sessão, se a pessoa não disser quem é, pergunte: **"Quem é você: José Carlos, Caique ou Teogenes?"** e não altere nada antes da resposta. Aceite variações (ex.: "Kaique", "Zé Carlos", "Teógenes").

## 3. Contexto da sessão
Depois de identificar a pessoa:
1. Rode `git -C .privado pull`.
2. Leia o arquivo de tarefas dela (ver seção 4), mostre o que está **Em andamento** ou **Bloqueada** e sugira a próxima tarefa (da fase mais baixa, respeitando dependências).
3. Se a pasta `.privado/` não existir, **não tente adivinhar as tarefas**: oriente a pessoa a pedir o acesso à equipe e pare por aí.

## 4. Divisão do trabalho
Cada pessoa trabalha na sua área e no seu arquivo de tarefas. Os detalhes de cada item ficam **só** em `.privado/tarefas/`.

**José Carlos** — back-end (autenticação, autorização, segurança, validação de entrada, segredos, dependências). Pastas: `backend/`. Arquivo: `.privado/tarefas/jose-carlos.md`
- **JC-1** (AUT-01, AUT-02, AUT-05, AUT-10): Permissões por papel nas rotas
- **JC-2** (AUT-03, AUT-04): Proteção de login e fim de sessão
- **JC-3** (AUT-07, AUT-09): Regras de senha e de conta
- **JC-4** (AUT-08): Credencial inicial do barbeiro (servidor)
- **JC-5** (SEG-01, SEG-02, SEG-05, SEG-06, SEG-07): Segredos e padronização de erros
- **JC-6** (SEG-03, SEG-04, MOR-04, DES-03, MOR-03): Cabeçalhos, dependências do servidor e rotas mortas
- **JC-7** (AUT-06): Sessão por cookie HttpOnly/CSRF
- **JC-8** (ARQ-01, ARQ-03, ARQ-06, TES-02, TES-03): Configuração de ambiente, build e automação

**Caique** — back-end (banco de dados, armazenamento, LGPD, arquitetura, regras de negócio, APIs, desempenho, infraestrutura). Pastas: `backend/`. Arquivo: `.privado/tarefas/caique.md`
- **CA-1** (DAD-01, DAD-04, QUA-20): Conexões de banco e transações
- **CA-2** (ARQ-02, QUA-02, QUA-03, QUA-12): Cálculo único de horários disponíveis
- **CA-3** (DAD-02): Concorrência de horários
- **CA-4** (QUA-01, QUA-05, QUA-08, QUA-14): Fluxos de agendamento: remarcar, concluir, fila
- **CA-5** (DAD-03): Exclusão segura de registros
- **CA-6** (DAD-05, DAD-06, DAD-07, DAD-10, MOR-01): Modelo de dados e migrações
- **CA-7** (QUA-04, QUA-16): Tratamento de data e hora
- **CA-8** (QUA-11, DES-04, ARQ-05): Lembretes e rotinas agendadas
- **CA-9** (QUA-17, QUA-19): Cálculos do painel (backend)
- **CA-10** (QUA-15): Foto de perfil (backend)
- **CA-11** (ARQ-07, DES-02): Padrão de respostas e paginação
- **CA-12** (DAD-08, DAD-09): Dados pessoais e retenção (LGPD)
- **CA-15** (TES-01): Testes de API
- **CA-16** (UX-02): Resumo da barbearia para o chefe
- **CA-17** (QUA-23, QUA-24): Vários serviços no mesmo agendamento (backend)

**Teogenes** — front-end e design (telas, componentes, cores, tipografia, navbar, ícones, imagens, responsividade, acessibilidade, textos). Pastas: `frontend/`. Arquivo: `.privado/tarefas/teogenes.md`
- **TE-1** (ARQ-04): Modernizar o build do front (Vite)
- **TE-2** (UX-07, UX-08, UX-09): Sistema visual: cores e tipografia
- **TE-3** (UX-03, UX-06, UX-01, UX-05): Navegação e estrutura de telas
- **TE-4** (UX-04, UX-10, UX-12, QUA-21): Componentes, estados e acessibilidade
- **TE-5** (UX-11, QUA-06, QUA-07, QUA-09, QUA-18): Telas do fluxo de agendamento
- **TE-6** (UX-13, UX-14, UX-15, QUA-10, QUA-22): Textos, datas e identidade
- **TE-7** (DES-01): Desempenho no navegador
- **TE-8** (MOR-01, MOR-02, MOR-05): Limpeza do front
- **TE-9** (QUA-01, QUA-05, QUA-08, QUA-11, QUA-15, QUA-16, QUA-17, QUA-19, QUA-13, AUT-06, AUT-08, DAD-08, ARQ-07, UX-02, SEG-03, SEG-08): Metades de tela dos contratos BE/FE
- **TE-10** (QUA-23): Escolher vários serviços no mesmo horário

> **JC-8/ARQ-01 é recomendado cedo, mas não é pré-requisito:** padroniza as versões instaladas em clones novos, no CI e no deploy. As três pessoas podem trabalhar em paralelo desde o início.

## 5. Limites
- Trabalhe só nas suas tarefas e nas suas pastas.
- Para mexer na área de outra pessoa (ou num arquivo compartilhado como `backend/src/index.js`), **pare e peça autorização** a quem é dono daquele arquivo.
- Itens marcados como contrato BE/FE: combine antes rota, campos, formatos e erros; cada um fica na sua ponta.

## 6. Fluxo de cada tarefa
1. Confira as dependências (não comece bloqueada).
2. Releia o código e o achado em `.privado/AUDITORIA.md`.
3. Mostre um plano curto antes de editar.
4. Implemente só o escopo da tarefa.
5. Teste conforme o critério "Como testar" da tarefa.
6. Marque os critérios de aceite e atualize o status em `.privado/tarefas/<voce>.md`.
7. Pergunte à pessoa antes de qualquer commit ou push.

## 7. Convenções
- Não deixe `console.log` de depuração nem código morto.
- Datas: construir com `new Date(ano, mes-1, dia)` para evitar deslocamento de fuso.
- Validação de entrada no servidor em toda rota que grava dados.
- Camadas: rota fina → controller → serviço (regra) → model (SQL). Evite SQL no controller.

## 8. Git
- Uma branch por tarefa: `nome/ID-descricao-neutra` (ex.: `caique/CA-1-conexoes-pool`).
- Commits pequenos; **nada direto na branch principal**.
- Nunca use `git add .`; adicione arquivos pelo nome.
- Commit e push **só quando a pessoa pedir**.

## 9. Segurança e sigilo
- Nada neste repositório (arquivos, branches, commits, issues, PRs, comentários) pode revelar falhas abertas, suas severidades, os arquivos afetados ou formas de exploração. O diagnóstico detalhado fica fora daqui, em `.privado/` (ignorado pelo Git).
- Nunca mostre nem versione senhas, chaves ou tokens; informe só o local e o tipo.
- Não apague dados nem rode migrations destrutivas sem autorização.
