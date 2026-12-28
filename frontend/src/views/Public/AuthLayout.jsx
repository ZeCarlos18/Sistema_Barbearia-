import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import heroImage from '../../assets/hero-barbeiro.webp';
import Brand from '../../components/Brand';
import styles from './Public.module.css';

/** Estrutura das telas de conta: formulário e, no desktop, a foto ao lado. */
export default function AuthLayout({ title, description, children, footer }) {
  useEffect(() => {
    document.title = `${title} | Barber Pro`;
  }, [title]);

  return (
    <div className={styles.split}>
      <main className={styles.panel}>
        <Link className={styles.home} to="/" aria-label="Barber Pro, início">
          <Brand />
        </Link>
        <div className={styles.formArea}>
          <h1>{title}</h1>
          {description && <p className={styles.lead}>{description}</p>}
          {children}
          {footer && <div className={styles.footer}>{footer}</div>}
        </div>
      </main>
      <img className={styles.photo} src={heroImage} alt="" />
    </div>
  );
}
