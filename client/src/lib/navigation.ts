import {
  BarChart3,
  Bell,
  Calculator,
  CalendarDays,
  Car,
  CircleUser,
  Coins,
  CreditCard,
  FileText,
  Handshake,
  Landmark,
  LayoutDashboard,
  Mail,
  PieChart,
  PiggyBank,
  Receipt,
  Repeat,
  Shield,
  ShoppingCart,
  Store,
  Target,
  TrendingUp,
  Users,
  Wallet,
  CandlestickChart,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
}

export interface NavGroup {
  label: string | null;
  items: NavItem[];
}

/** Single source for the sidebar and the Ctrl+K palette. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: null,
    items: [
      { to: "/overview", label: "Overview", icon: LayoutDashboard },
      { to: "/net-worth", label: "Net Worth", icon: PieChart },
      { to: "/calendar", label: "Calendar", icon: CalendarDays },
    ],
  },
  {
    label: "Accounts",
    items: [
      { to: "/bank-accounts", label: "Bank Accounts", icon: CreditCard },
      { to: "/credit-cards", label: "Credit Cards", icon: Wallet },
      { to: "/loans", label: "Loans", icon: Landmark },
      { to: "/lending", label: "Lending", icon: Handshake },
    ],
  },
  {
    label: "Cash flow",
    items: [
      { to: "/income", label: "Income", icon: TrendingUp },
      { to: "/salary-slips", label: "Salary Slips", icon: Receipt },
      { to: "/passive-income", label: "Passive Income", icon: Coins },
      { to: "/expenses", label: "Expenses", icon: ShoppingCart },
      { to: "/subscriptions", label: "Subscriptions", icon: Repeat },
      { to: "/budget", label: "Budget", icon: PiggyBank },
    ],
  },
  {
    label: "Investments",
    items: [
      { to: "/investments", label: "Investments", icon: BarChart3 },
      { to: "/stocks", label: "Stocks", icon: CandlestickChart },
      { to: "/goals", label: "Goals", icon: Target },
    ],
  },
  {
    label: "Tax & protection",
    items: [
      { to: "/tax", label: "Tax Planner", icon: Calculator },
      { to: "/gst", label: "GST", icon: Store },
      { to: "/insurance", label: "Insurance", icon: Shield },
    ],
  },
  {
    label: "Household",
    items: [
      { to: "/family", label: "Family", icon: Users },
      { to: "/vehicles", label: "Vehicles", icon: Car },
      { to: "/documents", label: "Documents", icon: FileText },
      { to: "/reminders", label: "Reminders", icon: Bell },
      { to: "/invites", label: "Invites", icon: Mail },
      { to: "/account", label: "Account", icon: CircleUser },
    ],
  },
];
