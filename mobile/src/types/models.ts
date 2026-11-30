export type UserRole = "ADMIN" | "OWNER" | "MANAGER" | "CASHIER" | "STAFF";

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId: string;
}

export interface OrganizationInfo {
  id: string;
  name: string;
  address: string;
  phone: string;
  receiptFooter?: string | null;
}

export interface Product {
  id: string;
  categoryId: string | null;
  name: string;
  sku: string;
  barcode: string | null;
  unit: string;
  productType: "RETAIL" | "RAW_MATERIAL" | "PACKAGING";
  isSellable: boolean;
  sellingPrice: number;
  avgCost: number;
  stockQty: number;
  reorderLevel: number;
}

export interface Category {
  id: string;
  name: string;
}

export interface Account {
  id: string;
  name: string;
  type: "CASH" | "MOBILE" | "BANK";
}

export interface TxCategory {
  id: string;
  name: string;
  type: "INCOME" | "EXPENSE";
}

export interface Contact {
  id: string;
  name: string;
  phone: string | null;
  balance: number;
  creditLimit: number | null;
}

export interface OrderItem {
  id: string;
  productId: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNo: string;
  customerName: string;
  customerPhone: string;
  deliveryDate: string;
  total: number;
  advancePaid: number;
  dueBalance: number;
  status: "PENDING" | "CONFIRMED" | "IN_PREPARATION" | "READY" | "DELIVERED" | "CANCELLED";
  notes: string | null;
  items: OrderItem[];
}

export interface DaySession {
  id: string;
  businessDate: string;
  status: "OPEN" | "CLOSED";
  openedAt: string;
}

export interface TodaySummary {
  revenue: number;
  collected: number;
  due: number;
  ordersCount: number;
  expenses: number;
}

export type OutboxMutationType =
  | "CREATE_SALE"
  | "CREATE_TX"
  | "CREATE_ORDER"
  | "UPDATE_ORDER_STATUS"
  | "COLLECT_DUE"
  | "OPEN_DAY";

export interface OutboxMutation {
  id: number;
  idempotencyKey: string;
  type: OutboxMutationType;
  payloadJson: string;
  createdAt: string;
  attempts: number;
  lastError: string | null;
}

export interface LocalReceipt {
  receiptNo: string;
  createdAt: string;
  customerName?: string | null;
  items: Array<{ name: string; quantity: number; unit: string; unitPrice: number; lineTotal: number }>;
  subtotal: number;
  discount: number;
  total: number;
  paid: number;
  due: number;
  paymentMethod: string;
}
