import { BadRequestException, Body, Controller, Get, HttpCode, NotFoundException, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { ChargeBilling, ConnectorType, PowerAllocation, VehicleKind } from '@prisma/client';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import type { EnergyPack } from '@condominio360/shared';
import { AuditService } from '../../common/audit.service';
import type { RequestContext } from '../../common/context';
import { Ctx, RequireModule, Roles } from '../../common/decorators';
import { PrismaService } from '../../prisma/prisma.service';
import { SmartChargeService } from './smartcharge.service';

class ConnectorDto {
  @IsInt() @Min(1) connectorNumber: number;
  @IsEnum(ConnectorType) type: ConnectorType;
  @IsNumber() @Min(1) maxPowerKw: number;
  @IsOptional() @IsString() parkingSpot?: string;
}

class CreateChargerDto {
  @IsString() @MaxLength(60) name: string;
  /** Identificador OCPP: letras, números, guion y guion bajo. */
  @Matches(/^[A-Za-z0-9_-]{3,48}$/) chargePointId: string;
  @IsOptional() @IsString() location?: string;
  @IsNumber() @Min(1) maxPowerKw: number;
  @IsOptional() @IsString() vendor?: string;
  @IsOptional() @IsString() model?: string;
  @IsOptional() @IsString() serialNumber?: string;
  @IsOptional() @IsString() authPassword?: string;
  @IsArray() @ArrayMinSize(1) @ValidateNested({ each: true }) @Type(() => ConnectorDto) connectors: ConnectorDto[];
}

class CommandDto {
  @IsIn(['RESET', 'ENABLE', 'DISABLE']) action: 'RESET' | 'ENABLE' | 'DISABLE';
}

class TariffDto {
  @IsOptional() @IsString() name?: string;
  @IsInt() @Min(1) centsPerKwh: number;
  @IsOptional() @IsInt() @Min(1) solarCentsPerKwh?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(23) solarStartHour?: number | null;
  @IsOptional() @IsInt() @Min(1) @Max(24) solarEndHour?: number | null;
}

class PackDto {
  @IsString() @MaxLength(60) name: string;
  @IsOptional() @IsString() description?: string;
  @IsInt() @Min(1000) energyWh: number;
  @IsInt() @Min(1) priceCents: number;
  @IsOptional() @IsInt() @Min(0) @Max(23) validStartHour?: number;
  @IsOptional() @IsInt() @Min(1) @Max(24) validEndHour?: number;
  @IsOptional() @IsEnum(VehicleKind) vehicleKind?: VehicleKind;
  @IsOptional() @Matches(/^#[0-9a-fA-F]{6}$/) color?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

class BuyPackDto {
  @IsOptional() @IsString() unitId?: string;
}

class EstimateDto {
  @IsString() connectorId: string;
  @IsEnum(VehicleKind) vehicleKind: VehicleKind;
  @IsInt() @Min(0) @Max(100) currentSoc: number;
  @IsInt() @Min(1) @Max(100) targetSoc: number;
  @IsOptional() @IsNumber() @Min(1) @Max(200) batteryKwh?: number;
}

class ReserveDto {
  @IsString() connectorId: string;
  @IsDateString() startsAt: string;
  @IsInt() @Min(15) @Max(480) durationMinutes: number;
  @IsIn([80, 100]) targetSoc: number;
  @IsEnum(VehicleKind) vehicleKind: VehicleKind;
  @IsOptional() @IsString() unitId?: string;
  @IsOptional() @IsEnum(ChargeBilling) billing?: ChargeBilling;
  @IsOptional() @IsInt() @Min(1) @Max(95) startSoc?: number;
  @IsOptional() @IsNumber() @Min(1) @Max(200) batteryKwh?: number;
}

class UpdateSessionDto {
  /** «Seguir hasta 100 %» / «Parar en 80 %». */
  @IsOptional() @IsIn([80, 100]) targetSoc?: number;
  @IsOptional() @IsBoolean() notify80?: boolean;
  @IsOptional() @IsBoolean() notifyEnd?: boolean;
}

class StartDto {
  @IsString() connectorId: string;
  /** App: 80 o 100. Inicio asistido por la administración: 10–100. */
  @IsInt() @Min(10) @Max(100) targetSoc: number;
  @IsEnum(ChargeBilling) billing: ChargeBilling;
  @IsOptional() @IsEnum(VehicleKind) vehicleKind?: VehicleKind;
  @IsOptional() @IsString() reservationId?: string;
  @IsOptional() @IsString() unitId?: string;
  @IsOptional() @IsString() @MaxLength(60) vehicleLabel?: string;
  @IsOptional() @IsNumber() @Min(1) @Max(200) batteryKwh?: number;
  @IsOptional() @IsInt() @Min(1) @Max(95) startSoc?: number;
  /** 0 visitante, 1 residente, 2 alta (flota o urgencia). Sólo la administración. */
  @IsOptional() @IsInt() @Min(0) @Max(2) priority?: number;
}

class PolicyDto {
  /** Tarifa EV (centavos por kWh): crea una nueva tarifa vigente si cambia. */
  @IsOptional() @IsInt() @Min(0) centsPerKwh?: number;
  @IsOptional() @IsNumber() @Min(0) @Max(10_000) evMaxKw?: number;
  @IsOptional() @IsEnum(PowerAllocation) allocation?: PowerAllocation;
  @IsOptional() @IsInt() @Min(15) @Max(2880) maxSessionMinutes?: number | null;
  @IsOptional() @IsInt() @Min(0) @Max(240) reservationGraceMinutes?: number;
  @IsOptional() @IsInt() @Min(0) idleFeeCentsPerHour?: number;
  @IsOptional() @IsInt() @Min(0) @Max(240) idleGraceMinutes?: number;
  @IsOptional() @IsInt() @Min(1) @Max(10) maxActiveSessionsPerUnit?: number;
}

class FaultDto {
  @IsOptional() @IsString() @MaxLength(120) message?: string;
}

function toPack(p: { id: string; name: string; description: string | null; energyWh: number; priceCents: number; validStartHour: number | null; validEndHour: number | null; vehicleKind: VehicleKind | null; color: string | null; active: boolean }): EnergyPack {
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    energyWh: p.energyWh,
    priceCents: p.priceCents,
    validStartHour: p.validStartHour,
    validEndHour: p.validEndHour,
    vehicleKind: p.vehicleKind,
    color: p.color,
    active: p.active,
  };
}

/** Módulo extra SMART CHARGE: sólo disponible si el condominio lo tiene activo. */
@ApiTags('smartcharge')
@ApiBearerAuth()
@RequireModule('SMART_CHARGE')
@Controller('smartcharge')
export class SmartChargeController {
  constructor(
    private readonly sc: SmartChargeService,
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  @Get('chargers')
  chargers(@Ctx() ctx: RequestContext) {
    return this.sc.chargers(ctx.condominiumId);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  @Post('chargers')
  createCharger(@Ctx() ctx: RequestContext, @Body() dto: CreateChargerDto) {
    return this.sc.createCharger(ctx, dto);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  @Post('chargers/:id/command')
  @HttpCode(200)
  command(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: CommandDto) {
    return this.sc.command(ctx, id, dto.action);
  }

  @Get('tariff')
  tariff(@Ctx() ctx: RequestContext) {
    return this.sc.activeTariff(ctx.condominiumId);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Put('tariff')
  setTariff(@Ctx() ctx: RequestContext, @Body() dto: TariffDto) {
    return this.sc.setTariff(ctx, dto);
  }

  @Get('packs')
  async packs(@Ctx() ctx: RequestContext) {
    const rows = await this.prisma.energyPack.findMany({
      where: { condominiumId: ctx.condominiumId, ...(ctx.isStaff ? {} : { active: true }) },
      orderBy: { priceCents: 'asc' },
    });
    return rows.map(toPack);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Post('packs')
  async createPack(@Ctx() ctx: RequestContext, @Body() dto: PackDto) {
    const p = await this.prisma.energyPack.create({ data: { ...dto, condominiumId: ctx.condominiumId } });
    await this.audit.log(ctx, 'PACK_CREATED', 'EnergyPack', p.id);
    return toPack(p);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Put('packs/:id')
  async updatePack(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: PackDto) {
    const r = await this.prisma.energyPack.updateMany({ where: { id, condominiumId: ctx.condominiumId }, data: dto });
    if (!r.count) throw new NotFoundException();
    return toPack(await this.prisma.energyPack.findUniqueOrThrow({ where: { id } }));
  }

  @Post('packs/:id/buy')
  buyPack(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: BuyPackDto) {
    return this.sc.buyPack(ctx, id, dto.unitId);
  }

  /** Vehículos de la unidad del residente (`S.veh`). */
  @Get('vehicles')
  vehicles(@Ctx() ctx: RequestContext) {
    return this.sc.vehicles(ctx);
  }

  @Get('wallet')
  wallet(@Ctx() ctx: RequestContext, @Query('unitId') unitId?: string) {
    return this.sc.wallet(ctx, unitId);
  }

  @Post('estimate')
  @HttpCode(200)
  estimate(@Ctx() ctx: RequestContext, @Body() dto: EstimateDto) {
    return this.sc.estimate(ctx, dto);
  }

  @Get('reservations')
  reservations(@Ctx() ctx: RequestContext, @Query('mine') mine?: string) {
    return this.sc.reservations(ctx, mine === 'true');
  }

  /** Turnos ocupados de un conector en un día (La Paz), sin datos de la unidad: grilla de horarios de la app. */
  @Get('connectors/:id/booked')
  booked(@Ctx() ctx: RequestContext, @Param('id') id: string, @Query('date') date: string) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '')) throw new BadRequestException('Fecha inválida (AAAA-MM-DD)');
    return this.sc.booked(ctx, id, date);
  }

  @Post('reservations')
  reserve(@Ctx() ctx: RequestContext, @Body() dto: ReserveDto) {
    return this.sc.reserve(ctx, dto);
  }

  @Post('reservations/:id/cancel')
  @HttpCode(200)
  cancel(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.sc.cancelReservation(ctx, id);
  }

  @Get('sessions')
  sessions(@Ctx() ctx: RequestContext, @Query('mine') mine?: string, @Query('active') active?: string) {
    return this.sc.sessions(ctx, { mine: mine === 'true', active: active === 'true' });
  }

  @Get('sessions/:id')
  session(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.sc.session(ctx, id);
  }

  @Post('sessions/start')
  start(@Ctx() ctx: RequestContext, @Body() dto: StartDto) {
    if (!ctx.isStaff && ![80, 100].includes(dto.targetSoc)) throw new BadRequestException('Elegí 80 % o 100 %');
    return this.sc.start(ctx, { ...dto, vehicleKind: dto.vehicleKind ?? 'AUTO' });
  }

  /** Tarifas y políticas de uso (duración máxima, tolerancia de reserva, ocupación, sesiones por unidad). */
  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO', 'CONTADOR')
  @Get('policy')
  policy(@Ctx() ctx: RequestContext) {
    return this.sc.policy(ctx.condominiumId);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR')
  @Put('policy')
  setPolicy(@Ctx() ctx: RequestContext, @Body() dto: PolicyDto) {
    return this.sc.setPolicy(ctx, dto);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  @Post('chargers/:id/fault')
  @HttpCode(200)
  fault(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: FaultDto) {
    return this.sc.reportFault(ctx, id, dto.message);
  }

  @Roles('ORG_ADMIN', 'ADMINISTRADOR', 'TECNICO')
  @Post('chargers/:id/repair')
  @HttpCode(200)
  repair(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.sc.repair(ctx, id);
  }

  /** Sesión en curso desde la app: objetivo 80/100 % y avisos. */
  @Patch('sessions/:id')
  updateSession(@Ctx() ctx: RequestContext, @Param('id') id: string, @Body() dto: UpdateSessionDto) {
    return this.sc.updateSession(ctx, id, dto);
  }

  @Post('sessions/:id/stop')
  @HttpCode(200)
  stop(@Ctx() ctx: RequestContext, @Param('id') id: string) {
    return this.sc.stop(ctx, id);
  }
}
