import {
  Column,
  CreateDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { Order } from '../../orders/entities/order.entity.js';

export type UserRole = 'CUSTOMER' | 'ADMIN';
export type AuthProvider = 'GOOGLE' | 'LOCAL';

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({ type: 'varchar', length: 255, unique: true })
  email!: string;

  @Column({ type: 'varchar', length: 100, unique: true, nullable: true })
  username!: string | null;

  @Column({ type: 'varchar', length: 150 })
  name!: string;

  @Column({ name: 'avatar_url', type: 'text', nullable: true })
  avatarUrl!: string | null;

  @Column({ type: 'varchar', length: 20, default: 'CUSTOMER' })
  role!: UserRole;

  @Column({
    name: 'google_id',
    type: 'varchar',
    length: 255,
    unique: true,
    nullable: true,
  })
  googleId!: string | null;

  @Column({
    name: 'password_hash',
    type: 'varchar',
    length: 255,
    nullable: true,
    select: false,
  })
  passwordHash!: string | null;

  @Column({
    name: 'auth_provider',
    type: 'varchar',
    length: 20,
    default: 'LOCAL',
  })
  authProvider!: AuthProvider;

  @Column({ type: 'varchar', length: 30, nullable: true })
  phone!: string | null;

  @Column({ name: 'default_address', type: 'text', nullable: true })
  defaultAddress!: string | null;

  @OneToMany('Order', 'user')
  orders?: Order[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt!: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
