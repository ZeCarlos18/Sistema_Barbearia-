/** Quantos serviços a API aceita num agendamento só. */
export const MAX_SERVICES = 10;

/** "2,5" vira ['2', '5'], sem repetir: a API recusa o mesmo serviço duas vezes. */
export const readIds = (value) => [...new Set(String(value || '').split(',').filter(Boolean))];

/** Os escolhidos, na ordem da escolha. Um serviço que saiu da lista fica de fora. */
export const pickServices = (services, ids) =>
  ids.map((id) => services.find((item) => String(item.id) === id)).filter(Boolean);

/** Vários serviços viram um só: nomes juntos, tempo e preço somados. */
export function combineServices(services) {
  const sum = (key) => services.reduce((total, item) => total + Number(item[key]), 0);
  return {
    ids: services.map(({ id }) => id),
    name: services.map(({ name }) => name).join(' + '),
    duration: sum('duration'),
    price: sum('price'),
  };
}
