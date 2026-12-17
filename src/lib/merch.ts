import type { Prisma } from "@prisma/client";
import { prisma } from "./db";

function forSale(where: Prisma.MerchProductWhereInput, take?: number) {
  return prisma.merchProduct.findMany({
    where: { published: true, active: true, variants: { some: { available: true } }, ...where },
    include: { variants: { where: { available: true }, select: { priceCents: true } } },
    orderBy: { createdAt: "desc" },
    take,
  });
}

/** Shirts, stickers and the like. */
export const getMerch = () => forSale({ wallArt: false });

/** Products marked as wall prints in the dashboard. */
export const getPrints = () => forSale({ wallArt: true });

/** The homepage row. onHomepage is null until someone chooses, and null counts as yes. */
export const getHomepageMerch = () => forSale({ wallArt: false, OR: [{ onHomepage: null }, { onHomepage: true }] }, 4);
