import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 1 File A(c): maps to operations.work_types
// (1788543000000-WorkOrderPhase2Schema). No created_by column, per the
// task's own explicit instruction.
@Entity({ name: 'work_types', schema: 'operations' })
export class WorkType {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'int' })
  code: number;

  @Column({ type: 'text' })
  name: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
