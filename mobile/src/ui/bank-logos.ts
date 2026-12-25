/* Bank and store logos for the bank picker: each issuer's own app icon from its website (apple-touch-icon), or a Simple Icons
   glyph where the site had none. Banks without one fall back to initials in the brand colour. Logos belong to their owners. */
import type { ImageSourcePropType } from 'react-native';

export const BANK_LOGOS: Record<string, ImageSourcePropType> = {
  aaa: require('../../assets/banks/aaa.png'),
  amazon: require('../../assets/banks/amazon.png'),
  amex: require('../../assets/banks/amex.png'),
  apple: require('../../assets/banks/apple.png'),
  barclays: require('../../assets/banks/barclays.png'),
  bilt: require('../../assets/banks/bilt.png'),
  boa: require('../../assets/banks/boa.png'),
  capone: require('../../assets/banks/capone.png'),
  chase: require('../../assets/banks/chase.png'),
  creditone: require('../../assets/banks/creditone.png'),
  discover: require('../../assets/banks/discover.png'),
  fidelity: require('../../assets/banks/fidelity.png'),
  gemini: require('../../assets/banks/gemini.png'),
  lowes: require('../../assets/banks/lowes.png'),
  navyfederal: require('../../assets/banks/navyfederal.png'),
  paypal: require('../../assets/banks/paypal.png'),
  robinhood: require('../../assets/banks/robinhood.png'),
  samsclub: require('../../assets/banks/samsclub.png'),
  target: require('../../assets/banks/target.png'),
  usaa: require('../../assets/banks/usaa.png'),
  usbank: require('../../assets/banks/usbank.png'),
  venmo: require('../../assets/banks/venmo.png'),
  verizon: require('../../assets/banks/verizon.png'),
  walmart: require('../../assets/banks/walmart.png'),
  wells: require('../../assets/banks/wells.png'),
};
