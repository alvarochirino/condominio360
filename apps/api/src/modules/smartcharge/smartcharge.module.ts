import { Module } from '@nestjs/common';
import { GreenModule } from '../green/green.controller';
import { FinanceModule } from '../finance/finance.module';
import { InternalOcppController } from './internal-ocpp.controller';
import { OcppClientService } from './ocpp-client.service';
import { SmartChargeController } from './smartcharge.controller';
import { SmartChargeService } from './smartcharge.service';

@Module({
  imports: [FinanceModule, GreenModule],
  controllers: [SmartChargeController, InternalOcppController],
  providers: [SmartChargeService, OcppClientService],
  exports: [SmartChargeService],
})
export class SmartChargeModule {}
