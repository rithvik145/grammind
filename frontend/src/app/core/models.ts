export interface Listing {
  id: string;
  businessType: string;
  state?: string;
  district?: string;
  village?: string;
  dscr?: number;
  monthlySurplus?: number;
  fundingRequired: number;
  ownerContribution?: number;
  breakEven?: number;
  riskLevel?: string;
  decisionKey?: string;
  udyam?: string;
  demo: boolean;
  mine: boolean;
  verified?: boolean;
  status?: string;
  sectors: string[];
  interests: number;
  interestAmount?: number;
}

export interface Scheme {
  id: string;
  name: string;
  agency?: string;
  kind: string;
  summary?: string;
  eligibility?: string;
  sectors: string[];
  states: string[];
  categories: string[];
  minFunding?: number;
  maxFunding?: number;
  benefit?: string;
  url?: string;
}

export interface Check { name: string; ok: boolean; hard: boolean; text: string; }
export interface Match { scheme: Scheme; fit: 'ELIGIBLE' | 'POSSIBLE' | 'NOT_ELIGIBLE'; score: number; checks: Check[]; }

export interface RegionRow {
  level: string;
  state: string;
  district?: string;
  name: string;
  population: number;
  children: number;
  share: number;
  listings: number;
  fundingAsked: number;
  interests: number;
  interestAmount: number;
  score: number;
  components?: Record<string, number>;
}

export interface RegionResponse { rows: RegionRow[]; source: string; method: string; }

export interface InterestRow {
  id: number;
  ts: number;
  listingId: string;
  business: string;
  state?: string;
  district?: string;
  supporter: string;
  amount: number;
  preference: string;
  status: string;
  note?: string;
  statusUpdated?: number;
}

export interface Note { id: number; ts: number; message: string; link?: string; read: boolean; }

export interface Citation { n: number; type: 'SCHEME' | 'LISTING' | 'CENSUS'; id: string; title: string; detail?: string; url?: string; }
export interface Answer { answer: string; citations: Citation[]; grounded: boolean; suggestions: string[]; specific: boolean; actions?: string[]; ai?: boolean; }

export interface Preset { id: number; name: string; report: string; format: string; filters: Record<string, string>; }

export const STAGES = [
  { key: 'NEW', label: 'New' },
  { key: 'UNDER_REVIEW', label: 'Under Review' },
  { key: 'MATCHED', label: 'Matched' },
  { key: 'CLOSED', label: 'Closed' },
];
