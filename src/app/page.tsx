import { ArrivalStage } from "@/components/arrival-stage";
import { Entrance } from "@/components/entrance";
import { getFeeds } from "@/lib/feeds";
import { photoManifest, site } from "@/lib/content";

export const revalidate = 3600;

export default async function Home() {
  const feeds = await getFeeds();
  return (
    <ArrivalStage
      data={{
        works: site.works,
        discoveries: site.discoveries,
        books: site.books,
        channels: site.channels,
        about: site.about,
        feeds,
        photos: photoManifest,
        profile: site.profile,
      }}
    >
      <Entrance />
    </ArrivalStage>
  );
}
