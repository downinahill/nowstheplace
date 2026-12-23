import { getPrintOptions } from "@/lib/merch";
import { ArtworkForm } from "@/components/ArtworkForm";

export default async function NewArt() {
  const prints = await getPrintOptions();
  return (
    <>
      <h1>Add a piece</h1>
      <ArtworkForm prints={prints} />
    </>
  );
}
