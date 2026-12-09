import '@mdi/font/css/materialdesignicons.css';
import 'vuetify/styles';
import { createVuetify } from 'vuetify';
import {
  VApp,
  VBtn,
  VCard,
  VDialog,
  VDivider,
  VIcon,
  VProgressLinear,
  VSlider,
  VSwitch,
} from 'vuetify/components';

export const vuetify = createVuetify({
  components: {
    VApp,
    VBtn,
    VCard,
    VDialog,
    VDivider,
    VIcon,
    VProgressLinear,
    VSlider,
    VSwitch,
  },
  theme: {
    defaultTheme: 'pashupatiDark',
    themes: {
      pashupatiDark: {
        dark: true,
        colors: {
          background: '#15120f',
          surface: '#1f1a16',
          'surface-variant': '#2d2620',
          primary: '#d4a23a',
          secondary: '#9e3e2b',
          info: '#7aa4a8',
          success: '#5a7e45',
          warning: '#e09f3e',
          'on-surface': '#f5efe6',
          'on-primary': '#1a140d',
        },
      },
    },
  },
});
