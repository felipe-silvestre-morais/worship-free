import {
  Baby,
  Bell,
  BookOpen,
  Bus,
  Cake,
  Calendar,
  Church,
  Clock,
  Coffee,
  Gift,
  Globe,
  HandCoins,
  HandHeart,
  Heart,
  Info,
  MapPin,
  Megaphone,
  Mic,
  Music,
  PartyPopper,
  Sprout,
  Star,
  Users,
  Utensils,
  type LucideIcon,
} from "lucide-react";
import type { AnnouncementIcon } from "../lib/types";

/** Icons for announcements, in the order the picker shows them, with a name for screen readers. */
export const ANNOUNCEMENT_ICONS: { id: AnnouncementIcon; icon: LucideIcon; name: string }[] = [
  { id: "megaphone", icon: Megaphone, name: "Notice" },
  { id: "calendar", icon: Calendar, name: "Date" },
  { id: "clock", icon: Clock, name: "Time" },
  { id: "map-pin", icon: MapPin, name: "Place" },
  { id: "users", icon: Users, name: "Group" },
  { id: "baby", icon: Baby, name: "Children" },
  { id: "coffee", icon: Coffee, name: "Coffee" },
  { id: "utensils", icon: Utensils, name: "Meal" },
  { id: "music", icon: Music, name: "Music" },
  { id: "book-open", icon: BookOpen, name: "Bible study" },
  { id: "heart", icon: Heart, name: "Care" },
  { id: "hand-heart", icon: HandHeart, name: "Serving" },
  { id: "church", icon: Church, name: "Church" },
  { id: "gift", icon: Gift, name: "Gift" },
  { id: "cake", icon: Cake, name: "Celebration" },
  { id: "party-popper", icon: PartyPopper, name: "Party" },
  { id: "star", icon: Star, name: "Special" },
  { id: "bell", icon: Bell, name: "Reminder" },
  { id: "info", icon: Info, name: "Information" },
  { id: "mic", icon: Mic, name: "Speaker" },
  { id: "bus", icon: Bus, name: "Trip" },
  { id: "sprout", icon: Sprout, name: "Growth" },
  { id: "globe", icon: Globe, name: "Mission" },
  { id: "hand-coins", icon: HandCoins, name: "Giving" },
];

const BY_ID = new Map(ANNOUNCEMENT_ICONS.map((i) => [i.id, i.icon]));

export function announcementIcon(id: AnnouncementIcon): LucideIcon {
  return BY_ID.get(id) ?? Megaphone;
}
