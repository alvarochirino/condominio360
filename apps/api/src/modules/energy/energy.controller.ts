import { Body, Controller, Get, HttpCode, Module, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, Matches, Max, Min } from 'class-validator';
import type { EnergyMode } from '@condominio360/shared';
import type { RequestContext } from '../../common/context';
import { Ctx, RequireModule, Roles } from '../../common/decorators';
import { laPazDay } from '../../common/time';
import { SmartChargeModule } from '../smartcharge/smartcharge.module';
import { ENERGY_PROVIDER } from './energy.provider';
import { EnergyService } from './energy.service';
import { SimulatedEnergyProvider } from './simulated.provider';

const STAFF = ['ORG_ADMIN', 'ADMINISTRADOR', 'CONTADOR', 'TECNICO'] as const;

class RulesDto {
  @IsOptional() @IsIn(['solar', 'tarifa', 'respaldo']) mode?: EnergyMode;
  @IsOptional() @IsInt() @Min(5) @Max(90) reservePct?: number;
  @IsOptional() @IsNumber() @Min(5) @Max(10_000) gridKw?: number;
  @IsOptional() @IsInt() @Min(0) gridCentsPerKwh?: number;
  @IsOptional() @IsBoolean() evFromBess?: boolean;
  @IsOptional() @IsBoolean() exportSurplus?: boolean;
}

class OutageDto {
  @IsBoolean() active: boolean;
}

class DateQuery {
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
}

/**
 * Energía · EMS (W7). FV, BESS, red y consumo salen del proveedor configurado (hoy simulado);
 * la carga EV sale de las sesiones y lecturas reales de SMART CHARGE.
 */
@ApiTags('energy')
@ApiBearerAuth()
@Controller('energy')
export class EnergyController {
  constructor(private readonly energy: EnergyService) {}

  /** Estado instantáneo, acumulados y curva de hoy. Lo usa también el Control Room (sin SMART ENERGY: red y consumo). */
  @Roles(...STAFF)
  @Get('live')
  live(@Ctx() ctx: RequestContext) {
    return this.energy.live(ctx.condominiumId);
  }

  @Roles(...STAFF)
  @Get('curve')
  curve(@Ctx() ctx: RequestContext, @Query() q: DateQuery) {
    return this.energy.curve(ctx.condominiumId, q.date ?? laPazDay().date);
  }

  @Roles(...STAFF)
  @Get('totals')
  totals(@Ctx() ctx: RequestContext, @Query() q: DateQuery) {
    return this.energy.totals(ctx.condominiumId, q.date ?? laPazDay().date);
  }

  @Roles(...STAFF)
  @RequireModule('SMART_ENERGY')
  @Get('rules')
  rules(@Ctx() ctx: RequestContext) {
    return this.energy.rules(ctx.condominiumId);
  }

  /** Reglas de prioridad y despacho: modo, reserva del BESS, límite de importación, tarifa de red, BESS→EV, inyección. */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  @RequireModule('SMART_ENERGY')
  @Put('rules')
  setRules(@Ctx() ctx: RequestContext, @Body() dto: RulesDto) {
    return this.energy.setRules(ctx, dto);
  }

  @Roles(...STAFF)
  @RequireModule('SMART_ENERGY')
  @Get('assets')
  assets(@Ctx() ctx: RequestContext) {
    return this.energy.assets(ctx.condominiumId);
  }

  /** Simular un corte de red (o restablecerla). */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @RequireModule('SMART_ENERGY')
  @Post('outage')
  @HttpCode(200)
  outage(@Ctx() ctx: RequestContext, @Body() dto: OutageDto) {
    return this.energy.setOutage(ctx, dto.active);
  }
}

@Module({
  imports: [SmartChargeModule],
  controllers: [EnergyController],
  // El proveedor Huawei (huawei.provider.ts) queda como interfaz pendiente: todos los sitios usan el simulador.
  providers: [EnergyService, { provide: ENERGY_PROVIDER, useClass: SimulatedEnergyProvider }],
  exports: [EnergyService],
})
export class EnergyModule {}
