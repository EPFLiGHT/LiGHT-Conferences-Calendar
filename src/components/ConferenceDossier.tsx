'use client';

import type { JSX } from 'react';
import { useSyncExternalStore } from 'react';
import NextLink from 'next/link';
import { Box, Button, Flex, Text, VStack } from '@chakra-ui/react';
import { Globe, FileText, Calendar, Link2 } from 'lucide-react';
import DeadlineCard from './DeadlineCard';
import ExternalLinkButton from './ExternalLinkButton';
import ConferenceDetails from './ConferenceDetails';
import SectionRule from './SectionRule';
import { formatTimeWithZone } from './format';
import { eventPath } from '@/constants/routes';
import { getDeadlineInfo, getNoDeadlineLabel } from '@/utils/parser';
import { exportConference } from '@/utils/ics';
import { secondaryButtonStyle } from '@/styles/buttonStyles';
import type { Conference, DeadlineInfo } from '@/types/conference';

const noSubscription = () => () => {};

/** False in prerendered HTML and while hydrating it, true afterwards. */
function useHydrated(): boolean {
  return useSyncExternalStore(noSubscription, () => true, () => false);
}

/** A deadline in the event's timezone only, so it reads the same at build time and in any browser. */
function StaticDeadline({ deadline }: { deadline: DeadlineInfo }): JSX.Element {
  return (
    <Box border="1px solid" borderColor="line.strong" p="5">
      <Text textStyle="eyebrow" color="brand.500" mb="2">
        {deadline.label}
      </Text>
      <Text fontSize="sm" color="brand.500" fontWeight="500">
        {deadline.datetime.toFormat('EEEE, MMMM dd, yyyy')}
      </Text>
      <Text fontSize="xs" color="gray.600">
        {formatTimeWithZone(deadline.datetime)}
      </Text>
    </Box>
  );
}

interface ConferenceDossierProps {
  conference: Conference;
  /** Offer a link to the event's own page. */
  linkToPage?: boolean;
}

/** Everything known about an event: details, deadlines and links. Shared by the modal and the event's page. */
export default function ConferenceDossier({ conference, linkToPage }: ConferenceDossierProps): JSX.Element {
  const hydrated = useHydrated();
  const deadlines = getDeadlineInfo(conference);

  return (
    <VStack align="stretch" gap="10">
      {/* Conference Details */}
      <Box>
        <SectionRule variant="modal" label="Details" trailing="§ 01" />
        <ConferenceDetails conference={conference} variant="modal" />
      </Box>

      {/* Deadlines */}
      <Box>
        <SectionRule variant="modal" label="Deadlines" trailing="§ 02" />
        {deadlines.length > 0 ? (
          <VStack align="stretch" gap="4">
            {deadlines.map((deadline) =>
              hydrated ? (
                <DeadlineCard key={deadline.key} deadline={deadline} variant="detailed" />
              ) : (
                <StaticDeadline key={deadline.key} deadline={deadline} />
              ),
            )}
          </VStack>
        ) : (
          <Text fontSize="sm" color="gray.600">
            {getNoDeadlineLabel(conference)}
          </Text>
        )}
      </Box>

      {/* Quick Links */}
      <Box>
        <SectionRule variant="modal" label="Resources" trailing="§ 03" />
        <Flex gap="3" wrap="wrap">
          {conference.link && (
            <ExternalLinkButton href={conference.link} variant="primary" size="md" px="5">
              <Flex align="center" gap="2">
                <Globe size={14} strokeWidth={1.75} />
                <span>Event Website</span>
              </Flex>
            </ExternalLinkButton>
          )}
          {conference.paperslink && (
            <ExternalLinkButton href={conference.paperslink} variant="secondary" size="md" px="5">
              <Flex align="center" gap="2">
                <FileText size={14} strokeWidth={1.75} />
                <span>Paper Submission</span>
              </Flex>
            </ExternalLinkButton>
          )}
          <Button onClick={() => exportConference(conference)} size="md" px="5" {...secondaryButtonStyle}>
            <Flex align="center" gap="2">
              <Calendar size={14} strokeWidth={1.75} />
              <span>Export to Calendar</span>
            </Flex>
          </Button>
          {linkToPage && (
            <Button asChild size="md" px="5" {...secondaryButtonStyle}>
              <NextLink href={eventPath(conference.id)} prefetch={false}>
                <Link2 size={14} strokeWidth={1.75} />
                Event Page
              </NextLink>
            </Button>
          )}
        </Flex>
      </Box>
    </VStack>
  );
}
