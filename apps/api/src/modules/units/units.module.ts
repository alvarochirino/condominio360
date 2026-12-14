import { Module } from '@nestjs/common';
import { FinanceModule } from '../finance/finance.module';
import { UnitsController } from './units.controller';

@Module({
  imports: [FinanceModule],
  controllers: [UnitsController],
})
export class UnitsModule {}
