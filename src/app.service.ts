import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class AppService {
  constructor(private readonly dataSource: DataSource) {}

  getHello(): string {
    return 'Hello World!';
  }

  async checkDatabaseHealth() {
    const [row] = await this.dataSource.query<
      Array<{ database: string; server_time: string }>
    >('SELECT current_database() AS database, NOW() AS server_time');

    return {
      status: 'ok',
      database: row.database,
      serverTime: row.server_time,
    };
  }
}
