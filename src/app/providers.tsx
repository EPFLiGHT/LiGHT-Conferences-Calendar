'use client';

import { ChakraProvider } from '@chakra-ui/react';
import EmotionRegistry from '@/components/EmotionRegistry';
import { system } from '@/theme';

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <EmotionRegistry>
      <ChakraProvider value={system}>{children}</ChakraProvider>
    </EmotionRegistry>
  );
}
