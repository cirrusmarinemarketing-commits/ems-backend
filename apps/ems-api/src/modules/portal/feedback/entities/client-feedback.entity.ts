import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

// Maps to portal.client_feedback in database/schema.sql. Append-only in
// practice -- no update/delete mutation exists for feedback in the old
// system either (DATABASE_V3.md), not a DB-enforced trigger, so this app
// simply never exposes a PATCH/DELETE for it (see feedback.controller.ts).
@Entity({ name: 'client_feedback', schema: 'portal' })
export class ClientFeedback {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'access_token_id', type: 'uuid' })
  accessTokenId: string;

  @Column({ name: 'client_id', type: 'uuid', nullable: true })
  clientId: string | null;

  @Column({ name: 'message', type: 'text' })
  message: string;

  @Column({ name: 'rating', type: 'smallint', nullable: true })
  rating: number | null;

  @Column({ name: 'sender_name', type: 'text', nullable: true })
  senderName: string | null;

  @Column({ name: 'sender_email', type: 'text', nullable: true })
  senderEmail: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
