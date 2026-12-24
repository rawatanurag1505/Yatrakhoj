import { PrismaClient } from "@prisma/client";
import { noteWrite } from "./saved";

// Social tokens are left out of every query unless the caller asks with omit: { accessToken: false } (SOC business rule)
const base = () => new PrismaClient({ omit: { socialAccount: { accessToken: true, refreshToken: true } } });
// every write made while answering a request is noted, so the screen can say "Saved" only when something was saved
// Some browser components reach this file through a lib module; there the client is only a stub and $extends would throw.
const make = () => (typeof window !== "undefined" ? base() : base().$extends({
  query: {
    $allModels: {
      async $allOperations({ model, operation, args, query }) {
        const result = await query(args);
        await noteWrite(model, operation, result);
        return result;
      },
    },
  },
}) as unknown as ReturnType<typeof base>); // the extension adds no members
const g = globalThis as unknown as { prisma?: ReturnType<typeof make> };
export const db = g.prisma ?? (g.prisma = make());
