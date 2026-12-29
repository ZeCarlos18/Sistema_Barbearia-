require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const db = require('./database');
const authRoutes = require('./routes/authRoutes');
const serviceRoutes = require('./routes/serviceRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const userRoutes = require('./routes/userRoutes');
const adminRoutes = require('./routes/adminRoutes');
const availableTimesRoutes = require('./routes/availableTimesRoutes');
const unavailabilityRoutes = require('./routes/unavailabilityRoutes');
const notificationRoutes = require('./routes/notificationRoutes');
const reminderSettingsRoutes = require('./routes/reminderSettingsRoutes');
const barberAvailabilityRoutes = require('./routes/barberAvailabilityRoutes');
const barberRoutes = require('./routes/barberRoutes');
const waitlistRoutes = require('./routes/waitListRoutes');
const jobRoutes = require('./routes/jobRoutes');
const JobService = require('./services/JobService');
const { authenticate, requireAdmin } = require('./middlewares/auth');
const { responseFormat } = require('./middlewares/responseFormat');
const AppError = require('./utils/AppError');
const { handleError } = require('./utils/errorHandler');
const { migrate } = require('./utils/migrations');

const app = express();

// Middleware
// CORS restrito ao(s) domínio(s) do frontend, evitando que qualquer site de terceiros
// chame a API diretamente a partir do navegador de um usuário.
const allowedOrigins = [process.env.FRONTEND_URL, 'http://localhost:3000'].filter(Boolean);
app.use(cors({ origin: allowedOrigins }));
app.use(responseFormat);

// Só as rotas que recebem foto, e só depois da sessão, aceitam um corpo maior que o padrão
const photoBody = bodyParser.json({ limit: '3mb' });
app.put('/api/barber/:id/avatar', authenticate, photoBody);
app.post('/api/admin/barbers', authenticate, requireAdmin, photoBody);
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Servir arquivos estáticos
app.use(express.static(path.join(__dirname, '../public')));

// Rotas básicas
app.get('/', (req, res) => {
  res.json({ message: 'API Barbearia funcionando!' });
});

// Rota para testar conexão com banco de dados
app.get('/api/test-db', async (req, res) => {
  try {
    const connection = await db.getConnection();
    const [rows] = await connection.query('SELECT 1 as test');
    connection.release();
    res.json({ 
      message: 'Conexão com MySQL funcionando!',
      test: rows[0]
    });
  } catch (error) {
    res.status(500).json({ 
      error: 'Erro ao conectar com banco de dados',
      details: error.message
    });
  }
});

// Rotas de Autenticação
app.use('/api/auth', authRoutes);

// Rotas de Serviços
app.use('/api/services', serviceRoutes);

// Rotas de Agendamentos
app.use('/api/appointments', appointmentRoutes);

// Rotas de Usuários
app.use('/api/users', userRoutes);

// Rotas de Administração
app.use('/api/admin', adminRoutes);

// Rotas de Horários Disponíveis
app.use('/api/available-times', availableTimesRoutes);

// Rotas de Indisponibilidades (RF12)
app.use('/api/unavailabilities', unavailabilityRoutes);

// Rotas de Notificações
app.use('/api/notifications', notificationRoutes);

// Rotas de Configuração de Lembretes
app.use('/api/reminder-settings', reminderSettingsRoutes);

// Rotas de Disponibilidade do Barbeiro
app.use('/api/barber-availability', barberAvailabilityRoutes);

// Rotas do Barbeiro (Dashboard consolidado)
app.use('/api/barber', barberRoutes);

// Rotas de Fila de Espera
app.use('/api/waitlist', waitlistRoutes);

// Rotinas automáticas, para um agendador externo
app.use('/api/jobs', jobRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: 'Rota não encontrada'
  });
});

// Tratamento de erros global
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return handleError(res, new AppError(413, 'PAYLOAD_TOO_LARGE', 'O envio passa do tamanho permitido.'));
  }

  console.error('Erro:', err);
  res.status(500).json({
    success: false,
    message: 'Erro no servidor'
  });
});

// Iniciar servidor
const PORT = process.env.PORT || 3001;
const startServer = () => app.listen(PORT, () => {
  console.log(`🚀 Servidor rodando na porta ${PORT}`);
  console.log(`📝 Teste a conexão: http://localhost:${PORT}/api/test-db`);
  console.log(`🔐 API de Autenticação: http://localhost:${PORT}/api/auth`);
  console.log(`\n📚 Endpoints disponíveis:`);
  console.log(`  POST   /api/auth/register     - Cadastro de usuário`);
  console.log(`  POST   /api/auth/login        - Login`);
  console.log(`  POST   /api/auth/logout       - Logout (requer autenticação)`);
  console.log(`  GET    /api/auth/profile      - Perfil do usuário (requer autenticação)`);
  console.log(`  GET    /api/auth/users        - Listar todos os usuários`);
  console.log(`  POST   /api/auth/forgot-password      - Enviar link de recuperação por e-mail`);
  console.log(`  GET    /api/auth/reset-password/:token - Validar link de recuperação`);
  console.log(`  POST   /api/auth/reset-password       - Definir nova senha com o token`);
  console.log(`  POST   /api/admin/barbers     - Criar barbeiro (requer autenticação)`);
  console.log(`  GET    /api/admin/barbers     - Listar barbeiros (requer autenticação)`);
  console.log(`  GET    /api/admin/barbers/:id - Detalhes barbeiro (requer autenticação)`);
  console.log(`  DELETE /api/admin/barbers/:id - Excluir barbeiro (requer autenticação)`);
  console.log(`  POST   /api/appointments/:id/confirm - Confirmar agendamento`);
  JobService.start();
});

// Os testes importam a API sem iniciar o servidor. O banco precisa estar pronto antes do primeiro pedido
if (require.main === module) {
  migrate(['boot'])
    .then(({ pending }) => {
      if (pending.length > 0) {
        console.log(`ℹ️  Migrações à espera de backup e de \`npm run setup\`: ${pending.join(', ')}`);
      }
      startServer();
    })
    .catch((error) => {
      console.error('❌ O banco não pôde ser preparado:', error.message || error.code);
      process.exit(1);
    });
}

module.exports = app;
