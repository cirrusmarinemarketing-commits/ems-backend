import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// claude_prompt.txt ("Phase 1 of a new ship-repair project system"), Task 1a:
// maps to projects.vessels (1788542000000-ProjectVessels).
//
// claude_prompt.txt ("Backend phase 2 of the ship-repair project system"),
// Part 1 File A(b)/Part 2: ownerName removed -- the owner name now lives on
// each project (one vessel has many projects/visits, each with its own
// owner name), not on the vessel itself.
@Entity({ name: 'vessels', schema: 'projects' })
export class Vessel {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'text' })
  name: string;

  // claude_prompt.txt ("Phase 1 — Work Order Job Classification Database
  // Schema & Migration"), Section 4: nullable so existing Vessel records
  // remain valid until an abbreviation is assigned -- schema only that
  // phase, no API/DTO change.
  //
  // claude_prompt.txt ("Backend Fix -- Work Order Legacy Column Mapping &
  // Vessel Abbreviation DTO"), Issue 2: this mapping was already correct
  // (name matches vessel_abbreviation); CreateVesselDto/UpdateVesselDto
  // now also accept/update it (see those files' own comments).
  @Column({ name: 'vessel_abbreviation', type: 'text', nullable: true })
  vesselAbbreviation: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @Column({ name: 'created_by', type: 'uuid' })
  createdBy: string;
}
