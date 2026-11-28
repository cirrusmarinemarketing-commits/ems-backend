import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to crm.interactions in database/schema.sql. Every INSERT/UPDATE/DELETE
// here re-fires crm.recompute_client_contact_dates (AFTER trigger), keeping
// crm.clients.last_contact_date/next_follow_up_date correct regardless of
// insertion order -- see clients/entities/client.entity.ts.
@Entity({ name: 'interactions', schema: 'crm' })
export class Interaction {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'client_id', type: 'uuid' })
  clientId: string;

  @Column({ name: 'contact_id', type: 'uuid', nullable: true })
  contactId: string | null;

  @Column({ name: 'type', type: 'varchar' })
  type: string;

  @Column({ name: 'occurred_on', type: 'date' })
  occurredOn: string;

  @Column({ name: 'summary', type: 'text' })
  summary: string;

  @Column({ name: 'outcome', type: 'text', nullable: true })
  outcome: string | null;

  @Column({ name: 'next_action', type: 'text', nullable: true })
  nextAction: string | null;

  @Column({ name: 'next_action_date', type: 'date', nullable: true })
  nextActionDate: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
