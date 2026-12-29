import { FiChevronRight, FiPlus } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import { Badge } from '../../components/ui/StatusBadge';
import useAsync from '../../hooks/useAsync';
import { fetchTeam } from '../../services/adminService';
import { formatPhone } from '../../utils/format';
import styles from './Team.module.css';

export default function Team() {
  const state = useAsync(fetchTeam);

  return (
    <>
      <PageHeader
        title="Equipe"
        actions={
          <Button icon={FiPlus} to="/team/new">
            Cadastrar<span className={styles.what}> barbeiro</span>
          </Button>
        }
      />
      <AsyncView state={state}>
        {(team) =>
          team.length === 0 ? (
            <EmptyState title="Nenhum barbeiro cadastrado">
              Cadastre o primeiro para os clientes poderem agendar.
            </EmptyState>
          ) : (
            <ul className={styles.team}>
              {team.map((barber) => (
                <li key={barber.id}>
                  <Link
                    className={barber.active ? styles.card : `${styles.card} ${styles.inactive}`}
                    to={`/team/${barber.id}`}
                  >
                    <Avatar size={null} name={barber.name} photoUrl={barber.photoUrl} />
                    <span className={styles.info}>
                      <strong>{barber.name}</strong>
                      {!barber.active && <Badge>Inativo</Badge>}
                      <span className={styles.phone}>{formatPhone(barber.phone) || 'Sem telefone'}</span>
                      {!barber.active && <span className={styles.note}>Não recebe agendamentos</span>}
                    </span>
                    <FiChevronRight size={24} strokeWidth={2.5} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          )
        }
      </AsyncView>
    </>
  );
}
