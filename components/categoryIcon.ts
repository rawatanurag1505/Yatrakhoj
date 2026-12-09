import { Bed, Compass, ForkKnife, House, Mountains, Storefront, Taxi, Tent } from "@phosphor-icons/react/dist/ssr";

// one icon per category, matched on its name; anything new gets the storefront
const ICONS: [RegExp, typeof Bed][] = [[/hotel/i, Bed], [/homestay/i, House], [/camp/i, Tent], [/taxi/i, Taxi], [/trek/i, Mountains], [/guide/i, Compass], [/restaurant|cafe/i, ForkKnife]];
export const iconFor = (name: string) => ICONS.find(([re]) => re.test(name))?.[1] ?? Storefront;
