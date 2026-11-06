import React from 'react';
import Link from 'next/link';
import Money from '@/components/ui/Money';

interface GroupRowProps {
  id: string;
  name: string;
  memberCount: number;
  owed: number;
  owing: number;
  lastActivity?: string | null;
  /** Columns for members and last activity on wide screens. */
  wide?: boolean;
}

export default function GroupRow({ id, name, memberCount, owed, owing, lastActivity, wide = false }: GroupRowProps) {
  const net = Math.round((owed - owing) * 100) / 100;
  const members = `${memberCount} member${memberCount !== 1 ? 's' : ''}`;

  return (
    <li className="ledger__item">
      <Link href={`/groups/${id}`} className={`ledger__row ${wide ? 'ledger__row--wide' : ''}`}>
        <span className="ledger__main">
          <span className="ledger__title">{name}</span>
          <span className="ledger__meta group-row__last-inline">
            {members}
            {lastActivity ? `, ${lastActivity}` : ''}
          </span>
        </span>
        {wide && <span className="group-row__members">{members}</span>}
        {wide && <span className="group-row__last">{lastActivity || 'No activity yet'}</span>}
        <span className="ledger__side">
          {net === 0 ? (
            <span className="ledger__note">Settled</span>
          ) : (
            <>
              <Money amount={net} signed />
              <span className="ledger__note">{net > 0 ? 'you are owed' : 'you owe'}</span>
            </>
          )}
        </span>
      </Link>
    </li>
  );
}
