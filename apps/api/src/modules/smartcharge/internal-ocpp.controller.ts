import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString } from 'class-validator';
import { Internal } from '../../common/decorators';
import { SmartChargeService } from './smartcharge.service';

class CpDto {
  @IsString() chargePointId: string;
}
class AuthDto extends CpDto {
  @IsOptional() @IsString() password?: string;
}
class BootDto extends CpDto {
  @IsOptional() @IsString() vendor?: string;
  @IsOptional() @IsString() model?: string;
  @IsOptional() @IsString() serialNumber?: string;
  @IsOptional() @IsString() firmware?: string;
}
class StatusDto extends CpDto {
  @IsInt() connectorId: number;
  @IsString() status: string;
  @IsOptional() @IsString() errorCode?: string;
  @IsOptional() @IsString() info?: string;
}
class IdTagDto extends CpDto {
  @IsString() idTag: string;
}
class StartedDto extends CpDto {
  @IsInt() connectorId: number;
  @IsString() idTag: string;
  @IsNumber() meterStart: number;
  @IsString() timestamp: string;
}
class MeterDto extends CpDto {
  @IsOptional() @IsInt() transactionId?: number;
  @IsOptional() @IsNumber() energyWh?: number;
  @IsOptional() @IsNumber() powerW?: number;
  @IsOptional() @IsNumber() soc?: number;
  @IsOptional() @IsString() timestamp?: string;
}
class StoppedDto extends CpDto {
  @IsInt() transactionId: number;
  @IsNumber() meterStop: number;
  @IsOptional() @IsString() timestamp?: string;
  @IsOptional() @IsString() reason?: string;
}

/**
 * Endpoints que consume exclusivamente el gateway OCPP (cabecera X-Internal-Key).
 * No deben exponerse en el balanceador público.
 */
@ApiExcludeController()
@Internal()
@Controller('internal/ocpp')
export class InternalOcppController {
  constructor(private readonly sc: SmartChargeService) {}

  @Post('authenticate') @HttpCode(200)
  authenticate(@Body() d: AuthDto) {
    return this.sc.authenticateCharger(d.chargePointId, d.password);
  }

  @Post('boot') @HttpCode(200)
  boot(@Body() d: BootDto) {
    return this.sc.onBoot(d);
  }

  @Post('heartbeat') @HttpCode(200)
  heartbeat(@Body() d: CpDto) {
    return this.sc.onHeartbeat(d.chargePointId);
  }

  @Post('disconnected') @HttpCode(200)
  disconnected(@Body() d: CpDto) {
    return this.sc.onDisconnected(d.chargePointId);
  }

  @Post('status') @HttpCode(200)
  status(@Body() d: StatusDto) {
    return this.sc.onStatus(d);
  }

  @Post('authorize') @HttpCode(200)
  authorize(@Body() d: IdTagDto) {
    return this.sc.onAuthorize(d);
  }

  @Post('transaction-started') @HttpCode(200)
  started(@Body() d: StartedDto) {
    return this.sc.onTransactionStarted(d);
  }

  @Post('meter-values') @HttpCode(200)
  meter(@Body() d: MeterDto) {
    return this.sc.onMeterValues(d);
  }

  @Post('transaction-stopped') @HttpCode(200)
  stopped(@Body() d: StoppedDto) {
    return this.sc.onTransactionStopped(d);
  }
}
