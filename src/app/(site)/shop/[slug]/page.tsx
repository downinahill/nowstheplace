import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";
import { getSettings } from "@/lib/settings";
import { BuyerInfo } from "@/components/BuyerInfo";
import { MerchPicker } from "./MerchPicker";

async function getProduct(slug: string) {
  return prisma.merchProduct.findFirst({
    where: { slug, published: true, active: true },
    include: { variants: { where: { available: true }, orderBy: { sortOrder: "asc" } } },
  });
}

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const p = await getProduct(params.slug);
  if (!p) return {};
  return { title: p.name, description: p.description || `${p.name}. Printed to order.`, openGraph: { images: p.imageUrl ? [p.imageUrl] : [] } };
}

export default async function MerchPage({ params }: { params: { slug: string } }) {
  const p = await getProduct(params.slug);
  if (!p || p.variants.length === 0) notFound();
  const settings = await getSettings();

  return (
    <div className="wrap">
      <p className="mono" style={{ marginTop: 24 }}>
        {p.wallArt ? <Link href="/work">← All wall art</Link> : <Link href="/shop">← All merch</Link>}
      </p>
      <MerchPicker
        product={{ slug: p.slug, name: p.name, description: p.description, imageUrl: p.imageUrl }}
        variants={p.variants.map((v) => ({ id: v.id, label: v.label, color: v.color, size: v.size, priceCents: v.priceCents, imageUrl: v.imageUrl }))}
      >
        <BuyerInfo s={settings} kind="merch" />
      </MerchPicker>
    </div>
  );
}
