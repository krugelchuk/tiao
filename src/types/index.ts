export type Role = "client" | "business" | "master";
export type BookingStatus =
  "pending_payment" | "confirmed" | "completed" | "cancelled" | "no_show";
export interface Business {
  lat?: number | null;
  lng?: number | null;
  city?: string;
  source?: string;
  sourceUrl?: string;
  bookable?: boolean;
  importedAt?: string;
  openingHours?: string;
  id: string;
  name: string;
  category: string;
  district: string;
  address: string;
  rating: number;
  reviewCount: number;
  image: string;
  description: string;
  today: boolean;
  tag: string;
}
export interface Master {
  id: string;
  businessId: string;
  name: string;
  specialty: string;
  avatar: string;
}
export interface Service {
  id: string;
  businessId: string;
  name: string;
  price: number;
  durationMin: number;
  prepaymentAmount: number;
}
export interface Slot {
  id: string;
  masterId: string;
  date: string;
  time: string;
  available: boolean;
}
export interface Booking {
  price?: number;
  durationMin?: number;
  serviceName?: string;
  id: string;
  userId: string;
  businessId: string;
  serviceId: string;
  masterId: string;
  date: string;
  time: string;
  status: BookingStatus;
  prepaymentPaid: number;
  tokensUsed: number;
  comment: string;
  clientName: string;
}
export interface User {
  businessId?: string;
  masterId?: string;
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  tokensBalance: number;
  referralCode: string;
  district: string;
  category: string;
}
export interface Referral {
  id: string;
  name: string;
  date: string;
  status: "registered" | "booked";
  bonus: number;
  role: Role;
}
export interface TokenTransaction {
  id: string;
  date: string;
  title: string;
  amount: number;
  bookingId?: string;
}
export interface Review {
  id: string;
  businessId: string;
  name: string;
  date: string;
  rating: number;
  text: string;
}
export interface Plan {
  id: string;
  name: string;
  price: number;
  commission: number;
  features: string[];
}
export interface BookingDraft {
  serviceId: string;
  masterId: string;
  date: string;
  time: string;
  comment: string;
  useTokens: boolean;
}
