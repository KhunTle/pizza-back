import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('shop_settings')
export class ShopSetting {
  @PrimaryColumn({ type: 'int', default: 1 })
  id!: number;

  @Column({ name: 'is_shop_open', type: 'boolean', default: true })
  isShopOpen!: boolean;

  @Column({ name: 'closed_message', type: 'text', nullable: true })
  closedMessage!: string | null;

  @Column({
    name: 'extra_cheese_price',
    type: 'numeric',
    precision: 10,
    scale: 2,
    default: 20,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  extraCheesePrice!: number;

  @Column({
    name: 'default_pizza_price',
    type: 'numeric',
    precision: 10,
    scale: 2,
    default: 180,
    transformer: {
      to: (value: number) => value,
      from: (value: string) => Number(value),
    },
  })
  defaultPizzaPrice!: number;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt!: Date;
}
