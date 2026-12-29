const crypto = require('crypto');
const express = require('express');
const router = express.Router();
const JobService = require('../services/JobService');
const AppError = require('../utils/AppError');
const { handleError } = require('../utils/errorHandler');

const digest = (text) => crypto.createHash('sha256').update(text).digest();

/** Só o agendador externo, com o segredo de JOBS_SECRET. Sem o segredo no ambiente, ninguém entra. */
const authorizeScheduler = (req, res, next) => {
  const secret = process.env.JOBS_SECRET;
  const sent = digest(req.get('authorization') || '');

  if (secret && crypto.timingSafeEqual(sent, digest(`Bearer ${secret}`))) return next();
  handleError(res, new AppError(401, 'UNAUTHENTICATED', 'Não autorizado.'));
};

// Executa as rotinas automáticas. A própria chamada acorda o servidor suspenso por inatividade
router.post('/run', authorizeScheduler, async (req, res) => {
  const results = await JobService.runAll();
  const failed = Object.values(results).includes('failed');

  res.status(failed ? 500 : 200).json({ success: !failed, data: results });
});

module.exports = router;
