# Backup e restauração do banco

O banco guarda a agenda, o faturamento e os dados pessoais dos clientes. Há duas proteções, e uma
não substitui a outra:

1. **Backup automático da hospedagem.** Na Aiven, ele é diário, e o plano define até quando dá para
   voltar. Confira na aba **Backups** do serviço e na
   [documentação](https://aiven.io/docs/products/mysql/concepts/mysql-backups).
2. **Cópia própria**, em arquivo, feita com os comandos abaixo. Continua disponível se o serviço ou
   a conta forem apagados.

## Quando fazer

- Toda semana, e guarde as quatro últimas.
- Antes de `npm run setup` em um banco com dados: as migrações de `backend/migrations/manual/`
  mudam ou removem o que já existe.
- Antes de definir `RETENTION_DAYS` pela primeira vez.

## Cópia própria

Use o `mysqldump` da mesma versão principal do servidor (8). Troque os valores entre `<>`; a senha
é pedida na hora, e não deve ir no comando.

```
mysqldump --host=<host> --port=<porta> --user=<usuário> -p --ssl-mode=VERIFY_CA --ssl-ca=<ca.pem> --single-transaction --no-tablespaces --set-gtid-purged=OFF --hex-blob --default-character-set=utf8mb4 --result-file=barbearia-AAAA-MM-DD.sql <banco>
```

- `--single-transaction` copia tudo como estava em um só momento, sem parar o sistema.
- `--result-file` evita que o PowerShell mude a codificação do arquivo. Não use `>`.
- Em um banco local, sem SSL, tire `--ssl-mode` e `--ssl-ca`.

A cópia terminou bem se a última linha do arquivo começa com `-- Dump completed`.

**Onde guardar.** O arquivo tem dados pessoais: guarde em um lugar com acesso restrito, nunca neste
repositório, e apague as cópias antigas.

## Restauração

Restaure sempre em um banco **novo e vazio**, e só depois aponte o sistema para ele. Assim o banco
atual continua intacto se algo der errado.

```
mysql --host=<host> --port=<porta> --user=<usuário> -p --default-character-set=utf8mb4 --execute="CREATE DATABASE <banco_novo>"
mysql --host=<host> --port=<porta> --user=<usuário> -p --default-character-set=utf8mb4 --execute="source barbearia-AAAA-MM-DD.sql" <banco_novo>
```

Na Aiven, acrescente `--ssl-mode=VERIFY_CA --ssl-ca=<ca.pem>` aos dois comandos. O backup
automático é restaurado pelo painel, que cria outro serviço a partir dele.

Depois:

1. Compare a quantidade de registros das tabelas `users`, `appointments` e `services` com a do banco
   de origem.
2. Defina `DB_NAME=<banco_novo>` e inicie o servidor. As migrações de `boot/` que faltarem são
   aplicadas sozinhas.
3. Entre com uma conta de cada papel e confira a agenda do dia.
4. Exclua de novo as contas que os clientes excluíram depois da data da cópia: elas voltam junto.

## Teste

Uma cópia só vale depois de restaurada uma vez. Repita o teste a cada três meses e depois de trocar
de plano ou de hospedagem, sempre em um banco separado do que está em uso.
