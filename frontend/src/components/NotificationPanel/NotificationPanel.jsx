import { Link } from 'react-router-dom';
import usePagedList from '../../hooks/usePagedList';
import useSubmit from '../../hooks/useSubmit';
import {
  deleteNotification,
  getNotifications,
  markNotificationAsRead,
} from '../../services/notificationService';
import { timeAgo } from '../../utils/dateUtils';
import Button from '../ui/Button';
import LoadMore from '../ui/LoadMore';
import Modal from '../ui/Modal';
import Notice from '../ui/Notice';
import { AsyncView, EmptyState } from '../ui/States';
import { OfferActions } from '../WaitlistOffer/WaitlistOffer';
import styles from './NotificationPanel.module.css';

/** A mensagem vem do servidor com a data em ISO; aqui ela vira "29/12/2026". */
function readableMessage(message) {
  return String(message).replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, '$3/$2/$1');
}

function NotificationItem({ item, canAnswerOffer, onChange, onClose }) {
  const unread = item.status === 'unread';
  const isOffer = item.type === 'waitlist_notified' && unread && canAnswerOffer;

  const read = useSubmit(async () => {
    await markNotificationAsRead(item.id);
    onChange();
  });
  const remove = useSubmit(async () => {
    await deleteNotification(item.id);
    onChange();
  });
  const error = read.error || remove.error;

  return (
    <li className={unread ? `${styles.item} ${styles.unread}` : styles.item}>
      <div className={styles.top}>
        <h3>{item.title}</h3>
        <span>{timeAgo(item.created_at)}</span>
      </div>
      <p>{readableMessage(item.message)}</p>
      {isOffer && item.waitlist_entry_id && (
        <OfferActions
          entryId={item.waitlist_entry_id}
          onAnswered={() => read.submit().then(onClose)}
        />
      )}
      {isOffer && !item.waitlist_entry_id && (
        <Link to="/home" onClick={onClose}>
          Responder na tela de início
        </Link>
      )}
      <div className={styles.actions}>
        {unread && (
          <Button variant="link" pending={read.pending} onClick={read.submit}>
            Marcar como lida
          </Button>
        )}
        <Button
          variant="subtle"
          aria-label="Excluir notificação"
          pending={remove.pending}
          onClick={remove.submit}
        >
          Excluir
        </Button>
      </div>
      {error && <Notice tone="danger">{error}</Notice>}
    </li>
  );
}

export default function NotificationPanel({ canAnswerOffers, onChange, onClose }) {
  const list = usePagedList(getNotifications);

  function handleChange() {
    list.reload();
    onChange();
  }

  return (
    <Modal title="Notificações" side onClose={onClose}>
      <AsyncView state={list}>
        {({ items }) =>
          items.length === 0 ? (
            <EmptyState title="Nenhuma notificação">Avisos sobre os seus horários aparecem aqui.</EmptyState>
          ) : (
            <ul className={styles.list}>
              {items.map((item) => (
                <NotificationItem
                  key={item.id}
                  item={item}
                  canAnswerOffer={canAnswerOffers}
                  onChange={handleChange}
                  onClose={onClose}
                />
              ))}
            </ul>
          )
        }
      </AsyncView>
      <LoadMore list={list} />
    </Modal>
  );
}
