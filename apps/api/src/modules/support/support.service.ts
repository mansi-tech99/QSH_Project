import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, TicketCategory, TicketPriority, TicketStatus } from '@prisma/client';
import { buildPaginationMeta } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';

@Injectable()
export class SupportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogs: AuditLogsService,
  ) {}

  async createTicketOrEnquiry(
    userId: string | undefined,
    dto: {
      guestName?: string;
      guestEmail?: string;
      guestMobile?: string;
      orderId?: string;
      category?: TicketCategory;
      priority?: TicketPriority;
      subject: string;
      message: string;
    },
  ) {
    const ticketNumber = `TKT-${Date.now().toString().slice(-6)}`;
    return this.prisma.supportTicket.create({
      data: {
        ticketNumber,
        userId,
        guestName: dto.guestName,
        guestEmail: dto.guestEmail,
        guestMobile: dto.guestMobile,
        orderId: dto.orderId,
        category: dto.category ?? TicketCategory.GENERAL_ENQUIRY,
        priority: dto.priority ?? TicketPriority.MEDIUM,
        subject: dto.subject,
        messages: {
          create: {
            senderType: 'CUSTOMER',
            message: dto.message,
          },
        },
      },
      include: { messages: true },
    });
  }

  async listCustomerTickets(userId: string) {
    return this.prisma.supportTicket.findMany({
      where: { userId },
      include: {
        order: { select: { orderNumber: true } },
        messages: { orderBy: { createdAt: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });
  }

  async replyCustomer(userId: string, ticketId: string, message: string) {
    const ticket = await this.prisma.supportTicket.findFirst({ where: { id: ticketId, userId } });
    if (!ticket) throw new NotFoundException('Ticket not found');

    await this.prisma.$transaction([
      this.prisma.supportTicketMessage.create({
        data: { ticketId, senderType: 'CUSTOMER', message },
      }),
      this.prisma.supportTicket.update({
        where: { id: ticketId },
        data: { status: TicketStatus.OPEN },
      }),
    ]);

    return this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
  }

  async listAdminTickets(page = 1, limit = 20, status?: TicketStatus) {
    const where: Prisma.SupportTicketWhereInput = status ? { status } : {};
    const [items, total] = await Promise.all([
      this.prisma.supportTicket.findMany({
        where,
        include: {
          user: { select: { id: true, fullName: true, email: true, mobile: true } },
          order: { select: { id: true, orderNumber: true } },
          messages: { orderBy: { createdAt: 'asc' } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.supportTicket.count({ where }),
    ]);
    return { items, meta: buildPaginationMeta(page, limit, total) };
  }

  async replyAdmin(
    ticketId: string,
    dto: { message: string; status?: TicketStatus },
    actorAdminId: string,
    actorEmail: string,
  ) {
    const ticket = await this.prisma.supportTicket.findUnique({ where: { id: ticketId } });
    if (!ticket) throw new NotFoundException('Ticket not found');

    await this.prisma.$transaction([
      this.prisma.supportTicketMessage.create({
        data: {
          ticketId,
          senderType: 'ADMIN',
          senderAdminId: actorAdminId,
          message: dto.message,
        },
      }),
      this.prisma.supportTicket.update({
        where: { id: ticketId },
        data: { status: dto.status ?? TicketStatus.WAITING_CUSTOMER },
      }),
    ]);

    await this.auditLogs.record({
      actorAdminId,
      actorEmail,
      action: 'SUPPORT_TICKET_REPLIED',
      targetType: 'SupportTicket',
      targetId: ticketId,
      metadata: { status: dto.status ?? TicketStatus.WAITING_CUSTOMER },
    });

    return this.prisma.supportTicket.findUnique({
      where: { id: ticketId },
      include: { messages: { orderBy: { createdAt: 'asc' } } },
    });
  }
}
