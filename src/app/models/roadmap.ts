// Mirrors the API DTOs in SmartCertify.Application/DTOs/StudyMaterialDTOs/StudyMaterialDto.cs

export type StudyDocumentStatus = 'Queued' | 'Processing' | 'Completed' | 'Failed';

/** One uploaded PDF. `roadmap` is filled by GET /study-materials/{id} once status is 'Completed'. */
export interface StudyDocument {
  id: number;
  fileName: string;
  pageCount: number;
  status: StudyDocumentStatus;
  statusMessage: string | null;   // progress text ("Writing questions (2/4)...") or the error
  createdAt: string;
  completedAt: string | null;
  roadmap?: Roadmap | null;
}

/** One page of a cursor-paged list (CursorPage<T> in the API). */
export interface CursorPage<T> {
  items: T[];
  nextCursor: number | null;
  hasMore: boolean;
}

export interface Roadmap {
  title: string;
  overview: string;
  modules: RoadmapModule[];
  frequentlyAskedQuestions: FrequentQuestion[];
}

export interface RoadmapModule {
  order: number;
  title: string;
  description: string;
  estimatedHours: number;
  topics: RoadmapTopic[];
}

export interface RoadmapTopic {
  name: string;
  objectives: string[];
  emphasis: number;
  sourcePages: number[];
  questions: GeneratedQuestion[];
}

export interface GeneratedQuestion {
  question: string;
  type: 'mcq' | 'short';
  choices: string[];
  answer: string;
  explanation: string;
  difficulty: 'easy' | 'medium' | 'hard';
  importance: 'high' | 'medium' | 'low';
  sourcePages: number[];
}

export interface FrequentQuestion {
  moduleTitle: string;
  topicName: string;
  topicEmphasis: number;
  question: GeneratedQuestion;
}
