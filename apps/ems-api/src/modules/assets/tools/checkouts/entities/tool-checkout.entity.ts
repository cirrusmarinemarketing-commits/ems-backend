import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to assets.tool_checkouts in database/schema.sql. Child table with an independent lifecycle (no created_by column).
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'tool_checkouts', schema: 'assets' })
export class ToolCheckout {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tool_id', type: 'uuid' })
  toolId: string;

  @Column({ name: 'borrower_id', type: 'uuid', nullable: true })
  borrowerId: string | null;

  // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
  // borrower_name was dropped from assets.tool_checkouts -- core.users.name
  // is the only copy now. Not a @Column: never persisted, only ever filled
  // in by ToolCheckoutService after a find, via attachUserNames().
  // borrowerId is nullable, so this can come back null in that case.
  borrowerName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as borrowerName above, same nullability.
  borrowerNickname: string | null;

  @Column({ name: 'issued_by_id', type: 'uuid', nullable: true })
  issuedById: string | null;

  @Column({ name: 'checked_out_at', type: 'timestamptz' })
  checkedOutAt: Date;

  @Column({ name: 'expected_return_at', type: 'timestamptz' })
  expectedReturnAt: Date;

  @Column({ name: 'returned_at', type: 'timestamptz', nullable: true })
  returnedAt: Date | null;

  @Column({ name: 'return_notes', type: 'text', nullable: true })
  returnNotes: string | null;

  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
