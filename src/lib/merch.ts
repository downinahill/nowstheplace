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

/** Every product still in Printful or Printify, for the "Print of this piece" menu in the dashboard. */
export const getPrintOptions = () =>
  prisma.merchProduct.findMany({
    where: { active: true },
    select: { id: true, name: true, published: true },
    orderBy: [{ wallArt: "desc" }, { name: "asc" }],
  });

/** The homepage row. onHomepage is null until someone chooses, and null counts as yes. */
export const getHomepageMerch = () => forSale({ wallArt: false, OR: [{ onHomepage: null }, { onHomepage: true }] }, 4);
