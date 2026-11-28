import { PrismaClient } from "@prisma/client";
// Social tokens are left out of every query unless the caller asks with omit: { accessToken: false } (SOC business rule)
const make = () => new PrismaClient({ omit: { socialAccount: { accessToken: true, refreshToken: true } } });
const g = globalThis as unknown as { prisma?: ReturnType<typeof make> };
export const db = g.prisma ?? (g.prisma = make());
