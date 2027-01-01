import {
  BarChart3,
  Bell,
  Calculator,
  CalendarDays,
  CalendarSync,
  CircleHelp,
  FileBarChart,
  Car,
  CircleUser,
  Coins,
  CreditCard,
  FileText,
  Handshake,
  Landmark,
  LayoutDashboard,
  LayoutGrid,
  KeyRound,
  Settings,
  ShieldCheck,
  Users2,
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

/** Single source for the sidebar, the phone menu and the Ctrl+K palette. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: null,
    items: [
      { to: "/overview", label: "Overview", icon: LayoutDashboard },
      { to: "/net-worth", label: "Net Worth", icon: PieChart },
      { to: "/calendar", label: "Calendar", icon: CalendarDays },
      { to: "/report", label: "Monthly Report", icon: FileBarChart },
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
      { to: "/recurring", label: "Repeating", icon: CalendarSync },
    ],
  },
  {
    label: "Investments",
    items: [
      { to: "/investments", label: "Investments", icon: BarChart3 },
      { to: "/stocks", label: "Stocks", icon: CandlestickChart },
    ],
  },
  {
    label: "Planning",
    items: [
      { to: "/budget", label: "Budget", icon: PiggyBank },
      { to: "/goals", label: "Goals", icon: Target },
      { to: "/afford", label: "Can I Afford It?", icon: CircleHelp },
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

/** Phone tab bar, either side of the Add button. Everything else is under More. */
export const TAB_ITEMS: [NavItem, NavItem, NavItem, NavItem] = [
  { to: "/overview", label: "Home", icon: LayoutDashboard },
  { to: "/expenses", label: "Expenses", icon: ShoppingCart },
  { to: "/calendar", label: "Calendar", icon: CalendarDays },
  { to: "/more", label: "More", icon: LayoutGrid },
];

export const ADMIN_NAV_ITEMS: Array<NavItem & { permission: string }> = [
  { to: "/admin/users", label: "Users", permission: "user.read", icon: Users2 },
  { to: "/admin/roles", label: "Roles", permission: "role.read", icon: ShieldCheck },
  { to: "/admin/permissions", label: "Permissions", permission: "permission.read", icon: KeyRound },
  { to: "/admin/settings", label: "Settings", permission: "admin.settings.read", icon: Settings },
];
