import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import EventPage from '@/components/EventPage';
import { readEvents } from '@/utils/eventFiles';
import { eventJsonLd, eventMetadata } from '@/utils/eventPages';
import type { Conference } from '@/types/conference';

interface Props {
  params: Promise<{ id: string }>;
}

// Every event is known at build time; any other id is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return readEvents().map(({ id }) => ({ id }));
}

async function findEvent({ params }: Props): Promise<Conference> {
  const { id } = await params;
  return readEvents().find((event) => event.id === id) ?? notFound();
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  return eventMetadata(await findEvent(props));
}

export default async function Page(props: Props) {
  const event = await findEvent(props);
  const jsonLd = eventJsonLd(event);
  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          // Escaped so event text can never close the script tag.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
        />
      )}
      <EventPage conference={event} />
    </>
  );
}
