import { Prisma } from '@prisma/client';

export const notDeletedAddress: Prisma.AddressWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};

export const notDeletedCategory: Prisma.CategoryWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};

export const notDeletedCoupon: Prisma.CouponWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};

export const notDeletedProduct: Prisma.ProductWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};

export const notDeletedUser: Prisma.UserWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};

export const notDeletedVariant: Prisma.ProductVariantWhereInput = {
  OR: [{ deletedAt: null }, { deletedAt: { isSet: false } }],
};

export const activeAuthSession: Prisma.AuthSessionWhereInput = {
  OR: [{ revokedAt: null }, { revokedAt: { isSet: false } }],
};

export const unconsumedOtp: Prisma.OtpVerificationWhereInput = {
  OR: [{ consumedAt: null }, { consumedAt: { isSet: false } }],
};

export const unreadNotification: Prisma.NotificationWhereInput = {
  OR: [{ readAt: null }, { readAt: { isSet: false } }],
};
