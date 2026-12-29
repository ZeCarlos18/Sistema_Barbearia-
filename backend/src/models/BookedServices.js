/**
 * Serviços de um agendamento ou de uma entrada na fila. O primeiro fica no próprio registro, em
 * service_id, e os demais em uma tabela à parte.
 */
class BookedServices {
  /**
   * @param {String} table - Tabela dos serviços além do primeiro
   * @param {String} key - Coluna dela que aponta para o registro
   * @param {String} record - Apelido do registro nas consultas; o do primeiro serviço é sempre "s"
   */
  constructor({ table, key, record }) {
    this.table = table;
    this.key = key;

    const extras = (value) => `(
      SELECT ${value} FROM ${table} e JOIN services x ON x.id = e.service_id WHERE e.${key} = ${record}.id
    )`;
    // Trechos de SQL com os serviços juntos: "Corte + Barba", "3,4" e a soma em minutos
    this.NAMES = `CONCAT_WS(' + ', s.name, ${extras("GROUP_CONCAT(x.name ORDER BY e.position SEPARATOR ' + ')")})`;
    this.IDS = `CONCAT_WS(',', ${record}.service_id, ${extras('GROUP_CONCAT(x.id ORDER BY e.position)')})`;
    this.MINUTES = `CAST(s.duration + COALESCE(${extras('SUM(x.duration)')}, 0) AS SIGNED)`;
  }

  /** Gravar os serviços além do primeiro de um registro novo. */
  async saveExtras(id, services, db) {
    const extras = services.slice(1);
    if (extras.length === 0) return;

    await db.query(
      `INSERT INTO ${this.table} (${this.key}, service_id, position) VALUES ?`,
      [extras.map((service, i) => [id, service.id, i + 1])]
    );
  }

  /** Trocar service_ids, que o banco devolve como texto, por uma lista de números. */
  static read(rows) {
    return rows.map((row) => ({ ...row, service_ids: row.service_ids.split(',').map(Number) }));
  }
}

module.exports = BookedServices;
