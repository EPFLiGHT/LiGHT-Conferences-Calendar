import type { JSX } from 'react';
import { Text } from '@chakra-ui/react';
import ConferenceDossier from './ConferenceDossier';
import ModalShell from './ModalShell';
import type { Conference } from '@/types/conference';

interface ConferenceModalProps {
  conference: Conference;
  onClose: () => void;
}

export default function ConferenceModal({ conference, onClose }: ConferenceModalProps): JSX.Element {
  return (
    <ModalShell
      onClose={onClose}
      eyebrow="Conference Dossier"
      title={
        <>
          {conference.title}{' '}
          <Text as="span" color="brand.400" fontWeight="500" className="tabular">
            {conference.year}
          </Text>
        </>
      }
      subtitle={
        <Text fontSize="sm" color="gray.600" lineHeight="1.55">
          {conference.full_name}
        </Text>
      }
    >
      <ConferenceDossier conference={conference} linkToPage />
    </ModalShell>
  );
}
