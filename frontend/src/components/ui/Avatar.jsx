import { useState } from 'react';
import { initials } from '../../utils/format';
import styles from './Avatar.module.css';

/** Foto da pessoa ou, sem foto (ou com a imagem quebrada), as iniciais. `size={null}`: o CSS manda. */
export default function Avatar({ name, photoUrl, size = 44 }) {
  const [brokenUrl, setBrokenUrl] = useState(null);
  const style = size && { width: size, height: size, fontSize: size * 0.5 };

  if (photoUrl && photoUrl !== brokenUrl) {
    return (
      <img
        className={styles.avatar}
        style={style}
        src={photoUrl}
        alt=""
        onError={() => setBrokenUrl(photoUrl)}
      />
    );
  }

  return (
    <span className={styles.avatar} style={style} aria-hidden="true">
      {initials(name)}
    </span>
  );
}
