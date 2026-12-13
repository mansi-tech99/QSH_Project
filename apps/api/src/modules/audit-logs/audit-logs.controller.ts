import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '@qsh/shared';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AuditLogsService } from './audit-logs.service';

@ApiTags('Admin - Audit Logs')
@ApiBearerAuth()
@Controller('admin/audit-logs')
export class AuditLogsController {
  constructor(private readonly auditLogsService: AuditLogsService) {}

  @Get()
  @RequirePermissions(PERMISSIONS.AUDIT_LOGS_VIEW)
  list(
    @Query() query: PaginationQueryDto,
    @Query('action') action?: string,
    @Query('targetType') targetType?: string,
    @Query('actorEmail') actorEmail?: string,
  ) {
    return this.auditLogsService.list({
      page: query.page,
      limit: query.limit,
      action,
      targetType,
      actorEmail,
    });
  }
}
