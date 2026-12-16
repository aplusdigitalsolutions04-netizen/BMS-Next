export interface AnalysisResult {
  summary: string;
  parameters: { name: string; value: string | null }[];
  buyerTerms?: string;
  fileName: string;
  filePath: string;
}

export interface SavedBid {
  id: string;
  gemOrderId: string | null;
  title: string;
  fileName: string;
  filePath: string;
  uploadedBy: string | null;
  offeredProduct: string | null;
  categoryCode?: string | null;
  buyerTerms?: string | null;
  extractedSummary?: string | null;
  bidStatus?: string | null;
  isCompleted?: number | boolean | null;
  completedOn?: string | null;
  completedBy?: string | null;
  firmId?: string | null;
  bidEndDate?: string | null;
  emdAmount?: number | string | null;
  epbgAmount?: number | string | null;
  bidValue?: number | string | null;
  department?: string | null;
  pdfOnDrive?: boolean | null;   // false = the bid PDF is only on this server, not in Google Drive
  parameters?: { id: string | number; parameterName: string; parameterValue: string | null }[];
  createdOn: string;
}

export interface EligibilityRow {
  required: string;
  status: 'AVAILABLE' | 'EXPIRED' | 'MISSING';
  matchedDocumentId: string | null;
  matchedTitle: string | null;
  expiryDate: string | null;
}

export interface EligibilityResult {
  firm: { id: string; name: string };
  summary: { total: number; available: number; expired: number; missing: number };
  rows: EligibilityRow[];
  noRequirementsFound: boolean;
}
