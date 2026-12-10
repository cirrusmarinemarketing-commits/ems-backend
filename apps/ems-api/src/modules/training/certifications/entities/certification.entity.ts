import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// Maps to hr.certifications in database/schema.sql.
// Status/type/priority columns are native Postgres enums in the database;
// mapped as varchar here since synchronize is disabled and the database
// enforces the real constraint.
@Entity({ name: 'certifications', schema: 'hr' })
export class Certification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'member_id', type: 'uuid', nullable: true })
  memberId: string | null;

  // [One user column per person link, pass 2 -- PROGRESS_LOG.md v31]
  // member_name was dropped from hr.certifications -- core.users.name is
  // the only copy now. Not a @Column: never persisted, only ever filled in
  // by CertificationService after a find, via attachUserNames(). memberId
  // is nullable, so this can come back null in that case.
  memberName: string | null;

  // [Include User Nickname in API Responses, claude_prompt.txt] Same
  // attachUserNames() call as memberName above.
  memberNickname: string | null;

  @Column({ name: 'cert_name', type: 'text' })
  certName: string;

  @Column({ name: 'cert_number', type: 'text', nullable: true })
  certNumber: string | null;

  @Column({ name: 'issuing_body', type: 'text' })
  issuingBody: string;

  @Column({ name: 'category', type: 'varchar' })
  category: string;

  @Column({ name: 'issue_date', type: 'date' })
  issueDate: string;

  @Column({ name: 'expiry_date', type: 'date', nullable: true })
  expiryDate: string | null;

  @Column({ name: 'status', type: 'varchar' })
  status: string;

  @Column({ name: 'document_url', type: 'text', nullable: true })
  documentUrl: string | null;

  @Column({ name: 'notes', type: 'text', nullable: true })
  notes: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
