import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ShipmentPartner, ShipmentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class ShippingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  isLiveCourierConfigured(): boolean {
    return Boolean(
      this.config.get<string>('SHIPROCKET_EMAIL') || this.config.get<string>('DELHIVERY_API_TOKEN'),
    );
  }

  async checkPincodeServiceability(pincode: string, weightGrams = 500) {
    if (!/^[1-9][0-9]{5}$/.test(pincode.trim())) {
      throw new BadRequestException('Please enter a valid 6-digit Indian PIN code');
    }

    const prefix = Number(pincode[0]);
    const estimatedDays = prefix <= 4 ? 3 : prefix <= 7 ? 4 : 5;
    const estimatedDate = new Date(Date.now() + estimatedDays * 24 * 60 * 60 * 1000);
    const weightKg = Math.max(0.5, Math.ceil(weightGrams / 500) * 0.5);
    const shippingCharge = weightKg <= 0.5 ? 79 : 79 + Math.round((weightKg - 0.5) * 40);

    return {
      pincode,
      serviceable: true,
      codAvailable: true,
      estimatedDays,
      estimatedDeliveryDate: estimatedDate.toISOString(),
      shippingCharge,
      courierPartner: this.config.get('DELHIVERY_API_TOKEN')
        ? ShipmentPartner.DELHIVERY
        : ShipmentPartner.SHIPROCKET,
      isSimulated: !this.isLiveCourierConfigured(),
      simulationNote: this.isLiveCourierConfigured()
        ? undefined
        : 'Sandbox delivery estimate (live Shiprocket/Delhivery credentials not configured)',
    };
  }

  async createOrAssignShipment(params: {
    orderId: string;
    orderNumber: string;
    partner?: ShipmentPartner;
    courierName?: string;
    trackingNumber?: string;
    estimatedDeliveryDate?: string;
  }) {
    const partner = params.partner ?? ShipmentPartner.SHIPROCKET;
    const isSimulated = !this.isLiveCourierConfigured() && !params.trackingNumber;
    const trackingNumber =
      params.trackingNumber ||
      `QSH-${partner.slice(0, 3)}-${Date.now().toString().slice(-6)}-${params.orderNumber.slice(-4)}`;

    const eta = params.estimatedDeliveryDate
      ? new Date(params.estimatedDeliveryDate)
      : new Date(Date.now() + 4 * 24 * 60 * 60 * 1000);

    const initialEvent = {
      status: ShipmentStatus.LABEL_CREATED,
      location: 'QSH Fulfillment Center, Bengaluru',
      description: isSimulated
        ? 'Shipment label generated (Simulated sandbox tracking)'
        : 'Shipment label generated and awaiting courier pickup',
      timestamp: new Date().toISOString(),
    };

    return this.prisma.shipment.upsert({
      where: { orderId: params.orderId },
      create: {
        orderId: params.orderId,
        partner,
        courierName: params.courierName || (partner === 'DELHIVERY' ? 'Delhivery Surface' : 'Shiprocket Express'),
        trackingNumber,
        awbCode: trackingNumber,
        status: ShipmentStatus.LABEL_CREATED,
        estimatedDeliveryDate: eta,
        isSimulated,
        trackingHistory: [initialEvent],
      },
      update: {
        partner,
        courierName: params.courierName,
        trackingNumber,
        awbCode: trackingNumber,
        estimatedDeliveryDate: eta,
        isSimulated,
      },
    });
  }

  async appendTrackingEvent(orderId: string, status: ShipmentStatus, location: string, description: string) {
    const shipment = await this.prisma.shipment.findUnique({ where: { orderId } });
    if (!shipment) return null;

    const history = Array.isArray(shipment.trackingHistory)
      ? (shipment.trackingHistory as Array<Record<string, unknown>>)
      : [];

    history.push({
      status,
      location,
      description,
      timestamp: new Date().toISOString(),
    });

    return this.prisma.shipment.update({
      where: { id: shipment.id },
      data: {
        status,
        trackingHistory: history as never,
        ...(status === ShipmentStatus.PICKED_UP ? { shippedAt: new Date() } : {}),
        ...(status === ShipmentStatus.DELIVERED ? { deliveredAt: new Date() } : {}),
      },
    });
  }

  async trackOrder(orderNumber: string, userId?: string) {
    const order = await this.prisma.order.findUnique({
      where: { orderNumber },
      include: {
        shipment: true,
        statusHistory: { orderBy: { createdAt: 'asc' } },
      },
    });
    if (!order || (userId && order.userId !== userId)) {
      throw new NotFoundException('Order tracking information not found');
    }

    return {
      orderNumber: order.orderNumber,
      orderStatus: order.status,
      placedAt: order.placedAt,
      deliveredAt: order.deliveredAt,
      statusHistory: order.statusHistory,
      shipment: order.shipment,
    };
  }
}
