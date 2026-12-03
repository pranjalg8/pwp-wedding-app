import { createTheme, type MantineColorsTuple } from '@mantine/core';

// Bougainvillea, sampled from the fort painting. The key stays "rose" so every page picks it up.
const rose: MantineColorsTuple = ['#fbf0f4', '#f5dde6', '#ebbccd', '#e09ab4', '#d87c9d', '#c65583', '#b03a68', '#962f58', '#7b2648', '#5e1c37'];
// Fort sandstone.
const gold: MantineColorsTuple = ['#faf4ea', '#f2e6d0', '#e6cfa5', '#d9b67a', '#cda15a', '#b98a43', '#946a2c', '#7c5823', '#63461c', '#4a3415'];
// Warm neutrals. gray.6 is Mantine's secondary text, kept above 4.5:1 on the page colour.
const gray: MantineColorsTuple = ['#f7f5f2', '#f1eeea', '#e8e3de', '#dcd6d0', '#c9c1ba', '#a39a93', '#6e645d', '#564d47', '#3c3530', '#28231f'];
const dark: MantineColorsTuple = ['#ece7e3', '#cfc8c3', '#a9a09a', '#786f6a', '#4b4441', '#3b3533', '#2c2826', '#242120', '#1b1918', '#141211'];
// Meaning colours, toned to sit beside the painting.
const teal: MantineColorsTuple = ['#eff4ec', '#dfe9d9', '#c2d4b8', '#a2bd94', '#86a975', '#5f8650', '#466b38', '#3a5a2e', '#2e4825', '#22361b'];
const orange: MantineColorsTuple = ['#fbf2ea', '#f5e2d0', '#eac6a4', '#dfa878', '#d38f55', '#bb7137', '#95541f', '#7c4519', '#633714', '#4a290f'];
const red: MantineColorsTuple = ['#fbefec', '#f5dad5', '#eab5ac', '#de8f82', '#d37265', '#be5042', '#a3372b', '#882d23', '#6c241c', '#501a14'];
const slate: MantineColorsTuple = ['#f1f3f5', '#e1e5e9', '#c5ccd4', '#a7b2bd', '#8c9aa8', '#6b7b8b', '#506070', '#42505d', '#34404b', '#262f38'];

export const theme = createTheme({
  respectReducedMotion: true,
  primaryColor: 'rose',
  primaryShade: { light: 6, dark: 7 },
  colors: { rose, gold, gray, dark, teal, green: teal, orange, yellow: gold, red, blue: slate, grape: slate },
  defaultRadius: 'md',
  radius: { xs: '4px', sm: '6px', md: '8px', lg: '12px', xl: '16px' },
  fontFamily: '"Source Sans 3", system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
  headings: {
    fontFamily: '"Cormorant Garamond", Georgia, "Times New Roman", serif',
    fontWeight: '600',
    sizes: {
      h1: { fontSize: '40px', lineHeight: '1.1' },
      h2: { fontSize: '32px', lineHeight: '1.15' },
      h3: { fontSize: '25px', lineHeight: '1.2' },
      h4: { fontSize: '20px', lineHeight: '1.25' },
    },
  },
  components: {
    Card: { defaultProps: { radius: 'lg', withBorder: true, shadow: 'none' } },
    Paper: { defaultProps: { radius: 'lg', withBorder: true, shadow: 'none' } },
    Button: { defaultProps: { radius: 'md' } },
    Badge: { defaultProps: { radius: 'sm', variant: 'light', tt: 'none', fw: 500 } },
  },
});
