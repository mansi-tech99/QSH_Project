import { Controller, Get, Query, Res } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Response } from 'express';
import { PERMISSIONS } from '@qsh/shared';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { ReportsService, ReportType } from './reports.service';

@ApiTags('Admin - Reports & Analytics')
@ApiBearerAuth()
@Controller('admin/reports')
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @RequirePermissions(PERMISSIONS.REPORTS_VIEW)
  @Get()
  getReport(
    @Query('type') type: ReportType = 'daily_sales',
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reportsService.generateReportData(type, from, to);
  }

  @RequirePermissions(PERMISSIONS.REPORTS_EXPORT)
  @Get('export')
  async exportReport(
    @Res() res: Response,
    @Query('type') type: ReportType = 'daily_sales',
    @Query('format') format: 'csv' | 'xlsx' | 'pdf' = 'csv',
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    const filename = `qsh-${type}-${new Date().toISOString().slice(0, 10)}`;

    if (format === 'xlsx') {
      const buffer = await this.reportsService.exportExcel(type, from, to);
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      );
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.xlsx"`);
      return res.send(buffer);
    }

    if (format === 'pdf') {
      const buffer = await this.reportsService.exportPdf(type, from, to);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}.pdf"`);
      return res.send(buffer);
    }

    const csv = await this.reportsService.exportCsv(type, from, to);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}.csv"`);
    return res.send(csv);
  }
}
