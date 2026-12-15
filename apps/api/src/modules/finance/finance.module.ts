import { Module } from '@nestjs/common';
import { FinanceController } from './finance.controller';
import { FinanceService } from './finance.service';
import { PAYMENT_PROVIDER, SimulatedPaymentProvider } from './payment-provider';

@Module({
  controllers: [FinanceController],
  // Pasarela de pagos: simulada hasta integrar un proveedor real (ver payment-provider.ts).
  providers: [FinanceService, { provide: PAYMENT_PROVIDER, useClass: SimulatedPaymentProvider }],
  exports: [FinanceService],
})
export class FinanceModule {}
