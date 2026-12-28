import Button from './Button';
import Notice from './Notice';
import styles from './States.module.css';

/** Rodapé de uma lista em páginas. `list` é o resultado de usePagedList. */
export default function LoadMore({ list }) {
  if (!list.data?.hasMore) return null;
  return (
    <div className={styles.more}>
      {list.moreError && <Notice tone="danger">{list.moreError}</Notice>}
      <Button variant="secondary" pending={list.loadingMore} onClick={list.loadMore}>
        Mostrar mais
      </Button>
    </div>
  );
}
