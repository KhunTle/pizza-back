import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import type { Order } from './order.entity.js';
import type { Pizza } from '../../pizzas/entities/pizza.entity.js';

export type CrustType = 'SOFT' | 'CRISPY';

@Entity('order_items')
export class OrderItem {
  @PrimaryGeneratedColumn()
  id!: number;

  @Column({ name: 'order_id', type: 'uuid' })
  orderId!: string;

  @ManyToOne('Order', 'items', { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'order_id' })
  order?: Order;

  @Column({ name: 'pizza_id', type: 'int', nullable: true })
  pizzaId!: number | null;

  @ManyToOne('Pizza', { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn({ name: 'pizza_id' })
  pizza?: Pizza | null;

  @Column({ name: 'pizza_name_snapshot', type: 'varchar', length: 120 })
  pizzaNameSnapshot!: string;

  @Column({ name: 'crust_type', type: 'varchar', length: 20 })
  crustType!: CrustType;

  @Column({ name: 'extra_cheese', type: 'boolean', default: false })
  extraCheese!: boolean;

  @Column({
    name: 'extra_cheese_price_snapshot',
    type: 'numeric',
    precision: 10,
    scale: 2,
    default: 0,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  extraCheesePriceSnapshot!: number;

  @Column({
    name: 'unit_price_snapshot',
    type: 'numeric',
    precision: 10,
    scale: 2,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  unitPriceSnapshot!: number;

  @Column({ type: 'int' })
  quantity!: number;

  @Column({
    type: 'numeric',
    precision: 10,
    scale: 2,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  subtotal!: number;

  @Column({ name: 'item_note', type: 'text', nullable: true })
  itemNote!: string | null;
}
