import {
  Activity,
  BarChart3,
  BookOpen,
  BookText,
  Bookmark,
  Building2,
  Droplets,
  FileText,
  GraduationCap,
  LayoutDashboard,
  LineChart,
  MessageSquareText,
  Radar,
  Rocket,
  Search,
  Settings,
  UserRound,
  Wallet,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  description: string;
}

export const NAV: { section: string; items: NavItem[] }[] = [
  {
    section: "Overview",
    items: [
      {
        label: "Dashboard",
        href: "/",
        icon: LayoutDashboard,
        description: "Market overview",
      },
      {
        label: "Intelligence Feed",
        href: "/feed",
        icon: Activity,
        description: "Detected market conditions",
      },
    ],
  },
  {
    section: "AI Assistant",
    items: [
      {
        label: "AI Analyst",
        href: "/analyst",
        icon: Radar,
        description: "Autonomous market briefings",
      },
      {
        label: "Ask TIDAL",
        href: "/ask",
        icon: MessageSquareText,
        description: "Evidence-backed answers",
      },
      {
        label: "Saved Reports",
        href: "/reports",
        icon: FileText,
        description: "Your research",
      },
    ],
  },
  {
    section: "Intelligence",
    items: [
      {
        label: "Perp Intelligence",
        href: "/perps",
        icon: LineChart,
        description: "Derivatives positioning",
      },
      {
        label: "Memecoin Radar",
        href: "/memecoins",
        icon: Rocket,
        description: "Solana token discovery",
      },
      {
        label: "Liquidity Intelligence",
        href: "/liquidity",
        icon: Droplets,
        description: "Depth, pools and stress",
      },
      {
        label: "Market Research",
        href: "/research",
        icon: Search,
        description: "Coins, sectors, comparisons",
      },
      {
        label: "Founder Intelligence",
        href: "/founder",
        icon: Building2,
        description: "Competitive position",
      },
    ],
  },
  {
    section: "Learning Centre",
    items: [
      {
        label: "Beginner Guides",
        href: "/learn",
        icon: GraduationCap,
        description: "Start here",
      },
      {
        label: "Trading Guides",
        href: "/learn/trading",
        icon: BarChart3,
        description: "Derivatives & liquidity",
      },
      {
        label: "Crypto Glossary",
        href: "/learn/glossary",
        icon: BookText,
        description: "Terms explained",
      },
    ],
  },
  {
    section: "Account",
    items: [
      {
        label: "Profile",
        href: "/profile",
        icon: UserRound,
        description: "Username, picture and sign-in",
      },
      {
        label: "Connected Wallets",
        href: "/wallets",
        icon: Wallet,
        description: "Read-only wallet intelligence",
      },
      {
        label: "Watchlist",
        href: "/watchlist",
        icon: Bookmark,
        description: "Monitoring & alerts",
      },
      {
        label: "Settings",
        href: "/settings",
        icon: Settings,
        description: "Preferences",
      },
    ],
  },
];

export const ALL_NAV = NAV.flatMap((s) => s.items);
export { BookOpen };
