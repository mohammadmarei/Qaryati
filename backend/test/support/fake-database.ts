import { Global, Module } from '@nestjs/common';
import { DataSource } from 'typeorm';

/** Enough of TypeORM's DataSource for services that only open a transaction. */
export const fakeDataSource = {
  query: jest.fn(),
  transaction: (fn: (manager: unknown) => unknown) => fn({}),
};

/** Import it in a test app so nothing needs MySQL. */
@Global()
@Module({
  providers: [{ provide: DataSource, useValue: fakeDataSource }],
  exports: [DataSource],
})
export class FakeDatabaseModule {}