const Waitlist = require('../models/Waitlist');
const WaitlistService = require('./WaitlistService');
const { withAgenda } = require('./withAgenda');

class WaitlistExpiryService {
  static async processExpiredOffers() {
    for (const entry of await Waitlist.findExpiredNotified()) {
      try {
        await withAgenda([entry.barber_id], async (connection) => {
          // A pessoa pode ter respondido enquanto a rotina esperava a vez
          const { status } = await Waitlist.findById(entry.id, connection);
          if (status === 'notified') await WaitlistService.closeOffer(entry, 'expired', connection);
        });
      } catch (err) {
        // A oferta continua como estava e volta na próxima execução; as demais seguem
        console.error(`[WaitlistExpiryService] Erro ao expirar a oferta ${entry.id}:`, err.message);
      }
    }
  }
}

module.exports = WaitlistExpiryService;
