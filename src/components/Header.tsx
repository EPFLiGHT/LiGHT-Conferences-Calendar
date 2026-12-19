'use client';

import type { JSX } from 'react';
import { usePathname } from 'next/navigation';
import NextLink from 'next/link';
import { Box, Container, Flex, HStack, Link, Text, Image } from '@chakra-ui/react';
import { useEffect, useState } from 'react';
import { Home, Calendar, Users } from 'lucide-react';
import { GitHubIcon } from './BrandIcons';
import { EXTERNAL_URLS } from '@/constants/routes';

const LAB_NAME_LINES = [
  { text: 'Laboratory for Intelligent', color: 'brand.500' },
  { text: 'Global Health & Humanitarian', color: 'brand.400' },
  { text: 'Response Technologies', color: 'brand.400' },
];

const NAV_LINKS = [
  { href: '/', label: 'Home', Icon: Home },
  { href: '/calendar', label: 'Calendar', Icon: Calendar },
  { href: '/speakers', label: 'Speakers', Icon: Users },
];

export default function Header(): JSX.Element {
  const pathname = usePathname();
  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    let rafId: number | null = null;
    let ticking = false;

    const updateScrollProgress = () => {
      const windowHeight = window.innerHeight;
      const documentHeight = document.documentElement.scrollHeight;
      const scrollTop = window.scrollY;
      const scrollableHeight = documentHeight - windowHeight;
      const progress = scrollableHeight > 0 ? (scrollTop / scrollableHeight) * 100 : 0;
      setScrollProgress(progress);
      ticking = false;
    };

    const handleScroll = () => {
      if (!ticking) {
        rafId = requestAnimationFrame(updateScrollProgress);
        ticking = true;
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();

    return () => {
      window.removeEventListener('scroll', handleScroll);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <Box
      position="sticky"
      top="0"
      zIndex="100"
      bg="whiteAlpha.900"
      backdropFilter="blur(12px) saturate(140%)"
      borderBottom="1px solid"
      borderColor="line.default"
    >
      {/* Scroll Progress Bar */}
      <Box
        position="absolute"
        bottom="-1px"
        left="0"
        h="1px"
        w={`${scrollProgress}%`}
        bg="brand.500"
        transition="width 0.1s linear"
        style={{ willChange: 'width' }}
      />
      <Container maxW="1200px" px={{ base: '4', md: '6' }} mx="auto">
        <Flex align="center" justify="space-between" py="5" gap={{ base: '2', md: '8' }}>
          {/* Logo and Brand */}
          <Flex align="center" gap={{ base: '2', md: '6' }} flex="1">
            <Link
              as="a"
              href={EXTERNAL_URLS.lightLab}
              target="_blank"
              rel="noopener noreferrer"
              display="flex"
              alignItems="center"
              gap="4"
              transition="all 0.3s"
              _hover={{ transform: 'scale(1.05)' }}
            >
              <Image
                src="/light-logo.png"
                alt="LiGHT Lab"
                h={{ base: '36px', md: '52px' }}
                w="auto"
                maxW={{ base: '120px', md: 'none' }}
                objectFit="contain"
                transition="opacity 0.2s ease"
                _hover={{ opacity: 0.85 }}
              />
              <Box
                display={{ base: 'none', xl: 'block' }}
                fontSize="xs"
                fontWeight="500"
                lineHeight="1.4"
                textTransform="uppercase"
                letterSpacing="0.12em"
              >
                {LAB_NAME_LINES.map(({ text, color }) => (
                  <Text key={text} color={color}>
                    {text}
                  </Text>
                ))}
              </Box>
            </Link>

            <Box
              w="1px"
              h="48px"
              bg="line.default"
              display={{ base: 'none', md: 'block' }}
            />

            <Box>
              <Text
                fontSize="xl"
                fontWeight="600"
                color="brand.500"
                lineHeight="1.15"
                letterSpacing="-0.015em"
              >
                Events Radar
              </Text>
              {/* One line would squeeze the lab name beside the logo. */}
              <Text
                textStyle="metaLabel"
                color="brand.400"
                mt="1.5"
                whiteSpace="nowrap"
                display={{ base: 'none', md: 'block' }}
              >
                Global Health,
                <br />
                Humanitarian & AI Events
              </Text>
            </Box>
          </Flex>

          {/* Navigation */}
          <HStack gap={{ base: '1', lg: '0' }} flexShrink="0">
            {NAV_LINKS.map(({ href, label, Icon }) => {
              const isActive = pathname === href;
              return (
                <Link
                  key={href}
                  as={NextLink}
                  href={href}
                  px={{ base: '2.5', lg: '4' }}
                  py={{ base: '2.5', lg: '2' }}
                  fontWeight="500"
                  fontSize="sm"
                  color={isActive ? 'brand.500' : 'brand.400'}
                  bg="transparent"
                  borderRadius="0"
                  position="relative"
                  textTransform="uppercase"
                  letterSpacing="0.14em"
                  transition="color 0.2s ease"
                  _hover={{
                    color: 'brand.500',
                    bg: 'transparent',
                    textDecoration: 'none',
                  }}
                  _after={{
                    content: '""',
                    position: 'absolute',
                    left: { base: '10px', lg: '16px' },
                    right: { base: '10px', lg: '16px' },
                    bottom: '4px',
                    height: '1px',
                    bg: isActive ? 'brand.500' : 'transparent',
                  }}
                >
                  <Flex align="center" gap="2">
                    <Box as="span" display="inline-flex" fontSize={{ base: '20px', lg: '14px' }}>
                      <Icon size="1em" strokeWidth={1.5} />
                    </Box>
                    <Text as="span" display={{ base: 'none', lg: 'inline' }}>{label}</Text>
                  </Flex>
                </Link>
              );
            })}
            <Link
              href={EXTERNAL_URLS.repo}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Star LiGHT Events Radar on GitHub"
              title="Star on GitHub"
              display={{ base: 'none', md: 'inline-flex' }}
              p="2"
              mr="-2"
              color="brand.400"
              _hover={{ color: 'brand.500' }}
            >
              <GitHubIcon size={18} strokeWidth={1.5} />
            </Link>
          </HStack>
        </Flex>
      </Container>
    </Box>
  );
}
