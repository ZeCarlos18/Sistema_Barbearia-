const MAX_SIDE = 320;
const ACCEPTED = ['image/png', 'image/jpeg', 'image/webp'];

/** Recorta a foto num quadrado pequeno antes do envio e devolve a data URL. */
export async function readPhoto(file) {
  if (!ACCEPTED.includes(file.type)) throw new Error('Envie uma foto PNG, JPG ou WebP.');

  let image;
  try {
    image = await createImageBitmap(file);
  } catch {
    throw new Error('Não foi possível abrir esta foto. Escolha outra.');
  }

  const side = Math.min(image.width, image.height);
  const size = Math.min(side, MAX_SIDE);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  canvas
    .getContext('2d')
    .drawImage(image, (image.width - side) / 2, (image.height - side) / 2, side, side, 0, 0, size, size);
  return canvas.toDataURL('image/webp', 0.8);
}
