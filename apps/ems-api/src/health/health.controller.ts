import { Controller, Get } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';

@Controller('health')
export class HealthController {
  constructor(@InjectDataSource() private readonly dataSource: DataSource) {}

  @Get()
  async check() {
    const [{ now, table_count }] = await this.dataSource.query(`
      SELECT now() AS now, (
        SELECT COUNT(*) FROM pg_tables
        WHERE schemaname IN ('core','projects','hr','operations','assets','fleet','inventory',
          'accounting','documents','automation','performance')
      ) AS table_count
    `);
    return {
      status: 'ok',
      database: 'connected',
      dbTime: now,
      tableCount: Number(table_count),
    };
  }
}
