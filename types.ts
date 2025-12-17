export interface PlannedActivity {
  topic: string;
  strategy: string;
  activity: string;
  resources: string;
  evaluation: string;
  evidence: string;
}

export interface BibliographyItem {
  reference: string;
}

export interface GeneratedPlan {
  subject: string;
  detectedObjective?: string;
  bloomLevel?: number;
  activities: PlannedActivity[];
  bibliography: BibliographyItem[];
}

export interface ChatMessage {
  role: 'user' | 'model';
  content: string;
}

export enum AppState {
  IDLE,
  ANALYZING_DOC,
  GENERATING_PLAN,
  FETCHING_BIBLIOGRAPHY,
  COMPLETE,
  ERROR
}