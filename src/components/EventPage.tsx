'use client';

import type { JSX } from 'react';
import NextLink from 'next/link';
import { Link } from '@chakra-ui/react';
import { ArrowLeft } from 'lucide-react';
import ConferenceDossier from './ConferenceDossier';
import Footer from './Footer';
import Header from './Header';
import PageMasthead from './PageMasthead';
import PageShell from './PageShell';
import TypeBadge from './TypeBadge';
import { ROUTES } from '@/constants/routes';
import type { Conference } from '@/types/conference';

/** Standalone page of one event. */
export default function EventPage({ conference }: { conference: Conference }): JSX.Element {
  return (
    <>
      <Header />
      <PageShell maxW="960px">
        <Link asChild textStyle="subhead" color="brand.400" mb="8" _hover={{ color: 'brand.500' }}>
          <NextLink href={ROUTES.home}>
            <ArrowLeft size={14} strokeWidth={1.75} />
            All events
          </NextLink>
        </Link>
        <PageMasthead
          eyebrow="LiGHT · Event"
          title={`${conference.title} ${conference.year}`}
          description={conference.full_name}
          trailing={<TypeBadge type={conference.type} />}
        />
        <ConferenceDossier conference={conference} />
      </PageShell>
      <Footer />
    </>
  );
}
