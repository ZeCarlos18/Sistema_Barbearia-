import { FiChevronRight, FiUserPlus } from 'react-icons/fi';
import { Link } from 'react-router-dom';
import PageHeader from '../../components/PageHeader';
import Avatar from '../../components/ui/Avatar';
import Button from '../../components/ui/Button';
import { AsyncView, EmptyState } from '../../components/ui/States';
import { Badge } from '../../components/ui/StatusBadge';
import useAsync from '../../hooks/useAsync';
import { fetchTeam } from '../../services/adminService';
import { formatPhone } from '../../utils/format';
import styles from './Chief.module.css';

export default function Team() {
  const state = useAsync(fetchTeam);

  return (
    <>
      <PageHeader
        title="Equipe"
        actions={
          <Button icon={FiUserPlus} to="/team/new">
            Cadastrar barbeiro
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
            <ul className={styles.people}>
              {team.map((barber) => (
                <li key={barber.id}>
                  <Link to={`/team/${barber.id}`}>
                    <Avatar name={barber.name} photoUrl={barber.photoUrl} />
                    <span className={styles.person}>
                      <strong>{barber.name}</strong>
                      <span>{formatPhone(barber.phone) || 'Sem telefone'}</span>
                    </span>
                    {!barber.active && <Badge>Inativo</Badge>}
                    <FiChevronRight size={20} aria-hidden="true" />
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
